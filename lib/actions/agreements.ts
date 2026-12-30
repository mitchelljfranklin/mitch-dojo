"use server";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getTranslations } from "next-intl/server";

import { prisma } from "@/lib/prisma";
import {
  agreementReminderDedupKey,
  listDocuments,
  recordStudentSignature,
} from "@/lib/db/agreements";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { sendEmail } from "@/lib/email/mailer";
import { claimReminderSend } from "@/lib/email/reminder-claim";
import {
  loadReminderDedupeStates,
  shouldAttemptReminder,
} from "@/lib/reminder-dedupe";
import { getEmailSettings, getOrganizationSettings } from "@/lib/settings";
import { complianceReminderSelectionSchema } from "@/lib/schemas/compliance";
import { localCalendarDateIso } from "@/lib/calendar-date";
import { NAME_MAX_LENGTH } from "@/lib/schemas/limits";
import { isValidIsoDateString } from "@/lib/utils";

export type AgreementSignatureState =
  { ok: boolean; message: string } | undefined;

export type AgreementReminderState =
  { ok: boolean; message: string } | undefined;

// Staff-record a paper signature (date + who signed). State-fed action —
// no revalidatePath; the client refreshes via useActionFeedback.
export async function recordAgreementSignatureAction(
  _previousState: AgreementSignatureState,
  formData: FormData,
): Promise<AgreementSignatureState> {
  const user = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const translate = await getTranslations("Students.signature");
  const studentId = String(formData.get("studentId") ?? "");
  const documentId = String(formData.get("documentId") ?? "");
  const signedByName = String(formData.get("signedByName") ?? "").trim();
  const signedAtRaw = String(formData.get("signedAt") ?? "").trim();

  if (!studentId || !documentId) {
    return { ok: false, message: translate("missing") };
  }
  if (!signedByName) {
    return { ok: false, message: translate("whoRequired") };
  }
  if (signedByName.length > NAME_MAX_LENGTH) {
    return { ok: false, message: translate("whoTooLong") };
  }
  if (
    !isValidIsoDateString(signedAtRaw) ||
    signedAtRaw > localCalendarDateIso()
  ) {
    return { ok: false, message: translate("invalidDate") };
  }
  const signedAt = new Date(`${signedAtRaw}T12:00:00`);
  if (Number.isNaN(signedAt.getTime())) {
    return { ok: false, message: translate("invalidDate") };
  }

  try {
    await recordStudentSignature({
      studentId,
      documentId,
      signedAt,
      signedByName,
      recordedById: user.id,
    });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.message === "Document not found." ||
        error.message.includes("Record to update not found") ||
        error.message.includes("Foreign key constraint"))
    ) {
      return { ok: false, message: translate("missing") };
    }
    throw error;
  }
  await logAudit(
    user.id,
    AUDIT_ACTIONS.RECORD_AGREEMENT,
    "Student",
    studentId,
    { documentId, signedByName },
  );
  return { ok: true, message: translate("recorded") };
}

// Staff-triggered agreement reminders for selected students. Sends the same
// agreementReminder template (and dedup key) as the scheduler, only for
// outstanding document versions, with an SMTP guard and an audit entry.
// Dedupe uses the shared helper: a SENT row for the key suppresses the resend
// while a FAILED attempt can be retried manually (the scheduler retries
// failures up to a bounded attempt count instead).
// State-fed action - no revalidatePath; the client refreshes on success.
export async function sendAgreementRemindersAction(
  _previousState: AgreementReminderState,
  formData: FormData,
): Promise<AgreementReminderState> {
  const user = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const translate = await getTranslations("Compliance.remind");
  const rawIds = formData.getAll("studentIds").map((value) => String(value));
  const parsed = complianceReminderSelectionSchema.safeParse({
    studentIds: rawIds,
  });
  if (!parsed.success) {
    return { ok: false, message: translate("noneSelected") };
  }
  const studentIds = [...new Set(parsed.data.studentIds)];
  if (studentIds.length === 0) {
    return { ok: false, message: translate("noneSelected") };
  }

  const { smtpHost } = await getEmailSettings();
  if (!smtpHost) {
    return { ok: false, message: translate("smtp") };
  }

  const [documents, students, organization] = await Promise.all([
    listDocuments(true),
    prisma.student.findMany({
      where: { id: { in: studentIds }, status: { in: ["ACTIVE", "TRIAL"] } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        guardianEmail: true,
        emailOptOut: true,
        agreements: { select: { documentId: true, version: true } },
      },
    }),
    getOrganizationSettings(),
  ]);
  const appName = organization.name;

  let sent = 0;
  let skippedDuplicate = 0;
  let skippedOptOut = 0;
  let skippedNoRecipient = 0;
  let failed = 0;

  const candidates: {
    student: (typeof students)[number];
    document: (typeof documents)[number];
    dedupKey: string;
  }[] = [];
  for (const student of students) {
    for (const document of documents) {
      const signature = student.agreements.find(
        (row) => row.documentId === document.id,
      );
      if (signature && signature.version === document.version) continue;
      candidates.push({
        student,
        document,
        dedupKey: agreementReminderDedupKey(
          student.id,
          document.id,
          document.version,
        ),
      });
    }
  }
  const dedupeStates = await loadReminderDedupeStates(
    candidates.map((candidate) => candidate.dedupKey),
  );

  for (const candidate of candidates) {
    const { student, document, dedupKey } = candidate;
    if (!shouldAttemptReminder(dedupeStates.get(dedupKey), "manual")) {
      skippedDuplicate += 1;
      continue;
    }
    if (student.emailOptOut) {
      skippedOptOut += 1;
      continue;
    }
    const recipient =
      student.email?.trim() || student.guardianEmail?.trim() || null;
    if (!recipient) {
      skippedNoRecipient += 1;
      continue;
    }

    const claim = await claimReminderSend({
      dedupKey,
      resourceKind: "student",
      resourceId: student.id,
      emailType: "AGREEMENTREMINDER",
      recipient,
      sentById: user.id,
      mode: "manual",
    });
    if (claim.outcome !== "claimed" || !claim.logId) {
      skippedDuplicate += 1;
      continue;
    }

    const result = await sendEmail(
      recipient,
      "agreementReminder",
      {
        studentName: `${student.firstName} ${student.lastName}`,
        documentTitle: document.title,
        appName,
      },
      { assessmentId: dedupKey, sentById: user.id, updateLogId: claim.logId },
    );
    if (result.ok) sent += 1;
    else failed += 1;
  }

  const skipped = skippedDuplicate + skippedOptOut + skippedNoRecipient;
  await logAudit(
    user.id,
    AUDIT_ACTIONS.SEND_AGREEMENT_REMINDER,
    "Compliance",
    undefined,
    {
      studentIds,
      sent,
      failed,
      skippedDuplicate,
      skippedOptOut,
      skippedNoRecipient,
      operational: "agreementReminders",
    },
  );

  if (sent > 0) {
    return {
      ok: true,
      message: translate("sent", { sent, skipped }),
    };
  }
  if (failed > 0) {
    return { ok: false, message: translate("failed") };
  }
  if (skippedDuplicate > 0) {
    return { ok: false, message: translate("alreadySent") };
  }
  return { ok: false, message: translate("noneSent") };
}
