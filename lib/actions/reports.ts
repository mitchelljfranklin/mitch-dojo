"use server";

import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { sendEmail } from "@/lib/email/mailer";
import {
  getCommunicationsSettings,
  getOrganizationSettings,
} from "@/lib/settings";
import { getField } from "@/lib/utils";

const birthdayWishSchema = z.object({
  studentId: z.string().trim().min(1).max(64),
});

export type BirthdayWishState =
  { error: string } | { ok: true; message: string } | undefined;

export async function sendBirthdayWishAction(
  _previousState: BirthdayWishState,
  formData: FormData,
): Promise<BirthdayWishState> {
  const actor = await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Reports.wishes");

  const communications = await getCommunicationsSettings();
  if (!communications.birthdayEmailsEnabled) {
    return { error: translate("disabled") };
  }

  const parsed = birthdayWishSchema.safeParse({
    studentId: getField(formData, "studentId"),
  });
  if (!parsed.success) return { error: translate("invalid") };

  const student = await prisma.student.findUnique({
    where: { id: parsed.data.studentId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      status: true,
      dateOfBirth: true,
      email: true,
      guardianEmail: true,
      emailOptOut: true,
    },
  });
  if (!student) return { error: translate("notFound") };

  const now = new Date();
  const month = now.getMonth();
  const day = now.getDate();
  const year = now.getFullYear();
  if (
    !student.dateOfBirth ||
    student.dateOfBirth.getUTCMonth() !== month ||
    student.dateOfBirth.getUTCDate() !== day
  ) {
    return { error: translate("notToday") };
  }
  if (student.status !== "ACTIVE" && student.status !== "TRIAL") {
    return { error: translate("notEligible") };
  }
  if (student.emailOptOut) return { error: translate("optedOut") };
  const recipient =
    student.email?.trim() || student.guardianEmail?.trim() || null;
  if (!recipient) return { error: translate("noRecipient") };

  const dedupKey = `birthday:${student.id}:${year}`;
  const previousLogs = await prisma.notificationLog.findMany({
    where: { assessmentId: dedupKey },
    orderBy: { sentAt: "desc" },
    select: { id: true, status: true },
  });
  if (previousLogs.some((log) => log.status === "SENT")) {
    return { error: translate("alreadySent") };
  }
  const failedLog = previousLogs.find((log) => log.status === "FAILED");

  const { name: appName } = await getOrganizationSettings();

  const result = await sendEmail(
    recipient,
    "birthday",
    {
      studentName: `${student.firstName} ${student.lastName}`,
      appName,
    },
    {
      assessmentId: dedupKey,
      sentById: actor.id,
      updateLogId: failedLog?.id,
    },
  );
  if (!result.ok) return { error: translate("sendFailed") };

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.SEND_BIRTHDAY_WISH,
    "Student",
    student.id,
    { year },
  );

  return { ok: true, message: translate("sent") };
}
