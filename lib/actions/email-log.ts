"use server";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  claimEmailLogRetry,
  getEmailLogById,
  releaseEmailLogRetry,
} from "@/lib/db/email-log";
import {
  emailLogNonRetryableReason,
  isRetryableEmailLogStatus,
} from "@/lib/schemas/email-log";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { sendEmail, sendTestEmail } from "@/lib/email/mailer";
import { createHouseholdPortalLink, createPortalLink } from "@/lib/db/portal";
import { getOrganizationSettings } from "@/lib/settings";
import { env } from "@/lib/env";
import { formatDateUtc } from "@/lib/utils";
import { getTranslations } from "next-intl/server";

export type EmailRetryState =
  { error: string } | { ok: true; message: string } | undefined;

type RetryTemplateType = Parameters<typeof sendEmail>[1];

type RetryPayload = {
  templateType: RetryTemplateType;
  recipient: string;
  tokens: Record<string, string>;
};

const RETRY_TEMPLATE_TYPES: Record<string, RetryTemplateType> = {
  CLASSREMINDER: "classReminder",
  PAYMENTREMINDER: "paymentReminder",
  BIRTHDAY: "birthday",
  TRIALFOLLOWUP: "trialFollowUp",
  PORTALLINK: "portalLink",
};

function utcMidnightOf(date: Date): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

// Retries a FAILED email by re-running the send with the CURRENT templates
// and freshly regenerated tokens, reusing the same log row (updateLogId) so
// status flips in place. Feeds useActionState — no revalidatePath
// (AGENTS.md); the client refreshes via useActionFeedback.
export async function retryEmailSendAction(
  _previousState: EmailRetryState,
  formData: FormData,
): Promise<EmailRetryState> {
  const user = await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.emailLog.errors");
  const logId = String(formData.get("logId") ?? "");

  const log = await getEmailLogById(logId);
  if (!log) {
    return { error: translate("missingLog") };
  }
  if (!isRetryableEmailLogStatus(log)) {
    return { error: translate("onlyFailed") };
  }
  const nonRetryableReason = emailLogNonRetryableReason(log.type);
  if (nonRetryableReason === "reset") {
    return {
      error: translate("reset"),
    };
  }
  if (nonRetryableReason === "booking") {
    return {
      error: translate("booking"),
    };
  }
  if (nonRetryableReason) {
    return { error: translate("missingRecord") };
  }

  // SMTP test emails bypass templates entirely and reuse the log row.
  if (log.type === "TEST") {
    if (!(await claimEmailLogRetry({ id: logId, sentById: user.id }))) {
      return { error: translate("onlyFailed") };
    }
    let testResult: Awaited<ReturnType<typeof sendTestEmail>>;
    try {
      testResult = await sendTestEmail(log.sentTo, user.id, logId);
      if (!testResult.ok) {
        await releaseEmailLogRetry(
          logId,
          testResult.message || translate("retryFailed"),
        );
      }
      await logAudit(
        user.id,
        AUDIT_ACTIONS.RETRY_EMAIL_SEND,
        "NotificationLog",
        logId,
        { emailed: testResult.ok },
      );
    } catch (error: unknown) {
      await releaseEmailLogRetry(logId, translate("retryFailed"));
      throw error;
    }
    return testResult.ok
      ? { ok: true, message: translate("testSent") }
      : { error: translate("retryFailed") };
  }

  if (!(await claimEmailLogRetry({ id: logId, sentById: user.id }))) {
    return { error: translate("onlyFailed") };
  }

  let result: Awaited<ReturnType<typeof sendEmail>>;
  try {
    const { name: appName, defaultLocale } = await getOrganizationSettings();
    const translateEmail = await getTranslations({
      locale: defaultLocale,
      namespace: "Email",
    });
    const payload = await regenerateEmail(
      log.type,
      log.dedupKey,
      log.sentTo,
      appName,
      defaultLocale,
      translateEmail("at"),
    );
    if (!payload) {
      await releaseEmailLogRetry(logId, translate("missingRecord"));
      return {
        error: translate("missingRecord"),
      };
    }

    result = await sendEmail(
      payload.recipient,
      payload.templateType,
      payload.tokens,
      {
        assessmentId: log.dedupKey ?? undefined,
        sentById: user.id,
        updateLogId: logId,
      },
    );

    await logAudit(
      user.id,
      AUDIT_ACTIONS.RETRY_EMAIL_SEND,
      "NotificationLog",
      logId,
      { emailed: result.ok },
    );
  } catch (error: unknown) {
    await releaseEmailLogRetry(logId, translate("retryFailed"));
    throw error;
  }

  return result.ok
    ? { ok: true, message: translate("retried") }
    : { error: translate("retryFailed") };
}

// Rebuilds the template type, recipient and token map for a retry from
// current data using the dedup key recorded on the log row. Returns null when
// the underlying record is gone or the type cannot be rebuilt.
async function regenerateEmail(
  type: string,
  dedupKey: string | null,
  fallbackRecipient: string,
  appName: string,
  locale: string,
  atLabel: string,
): Promise<RetryPayload | null> {
  const templateType = RETRY_TEMPLATE_TYPES[type];
  if (!templateType) return null;

  // Portal links contain a one-time raw token that is never stored — a
  // retry issues a FRESH portal link for the same member or household.
  if (type === "PORTALLINK") {
    if (!dedupKey) return null;
    if (dedupKey.startsWith("portal-link:household:")) {
      const householdId = dedupKey.slice("portal-link:household:".length);
      const household = await prisma.household.findUnique({
        where: { id: householdId },
        select: { name: true },
      });
      if (!household) return null;
      let link;
      try {
        link = await createHouseholdPortalLink(householdId, env.APP_URL);
      } catch {
        return null;
      }
      if (link.outcome !== "sent") return null;
      const expiryDays = Math.max(
        1,
        Math.ceil((link.expiresAt.getTime() - Date.now()) / 86_400_000),
      );
      return {
        templateType,
        recipient: link.recipient,
        tokens: {
          studentName: household.name,
          portalUrl: link.url,
          expiryDays: String(expiryDays),
          appName,
        },
      };
    }
    if (!dedupKey.startsWith("portal-link:")) return null;
    const studentId = dedupKey.slice("portal-link:".length);
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { firstName: true, lastName: true },
    });
    if (!student) return null;
    let link;
    try {
      link = await createPortalLink(studentId, env.APP_URL);
    } catch {
      return null;
    }
    if (link.outcome !== "sent") return null;
    const expiryDays = Math.max(
      1,
      Math.ceil((link.expiresAt.getTime() - Date.now()) / 86_400_000),
    );
    return {
      templateType,
      recipient: link.recipient,
      tokens: {
        studentName: `${student.firstName} ${student.lastName}`,
        portalUrl: link.url,
        expiryDays: String(expiryDays),
        appName,
      },
    };
  }

  if (!dedupKey) return null;
  const parts = dedupKey.split(":");

  // class-reminder:{sessionId}:{studentId}
  if (type === "CLASSREMINDER" && parts[0] === "class-reminder") {
    const session = await prisma.classSession.findUnique({
      where: { id: parts[1] ?? "" },
      select: {
        startTime: true,
        date: true,
        course: { select: { name: true } },
      },
    });
    const student = await prisma.student.findUnique({
      where: { id: parts[2] ?? "" },
      select: { firstName: true, lastName: true },
    });
    if (!session || !student) return null;
    return {
      templateType,
      recipient: fallbackRecipient,
      tokens: {
        studentName: `${student.firstName} ${student.lastName}`,
        className: session.course.name,
        classTime: `${formatDateUtc(session.date, locale)} ${atLabel} ${session.startTime}`,
        appName,
      },
    };
  }

  // payment-due:{invoiceId} | payment-overdue:{invoiceId} | payment-manual:...
  if (
    type === "PAYMENTREMINDER" &&
    (parts[0] === "payment-due" ||
      parts[0] === "payment-overdue" ||
      parts[0] === "payment-manual")
  ) {
    const invoice = await prisma.invoice.findUnique({
      where: { id: parts[1] ?? "" },
      select: {
        number: true,
        dueDate: true,
        student: { select: { firstName: true, lastName: true } },
      },
    });
    if (!invoice) return null;
    return {
      templateType,
      recipient: fallbackRecipient,
      tokens: {
        studentName: `${invoice.student.firstName} ${invoice.student.lastName}`,
        invoiceNumber: String(invoice.number),
        dueDate: formatDateUtc(invoice.dueDate, locale),
        appName,
      },
    };
  }

  // birthday:{studentId}:{year}
  if (type === "BIRTHDAY" && parts[0] === "birthday") {
    const student = await prisma.student.findUnique({
      where: { id: parts[1] ?? "" },
      select: { firstName: true, lastName: true },
    });
    if (!student) return null;
    return {
      templateType,
      recipient: fallbackRecipient,
      tokens: {
        studentName: `${student.firstName} ${student.lastName}`,
        appName,
      },
    };
  }

  // trial-followup:{studentId}
  if (type === "TRIALFOLLOWUP" && parts[0] === "trial-followup") {
    const student = await prisma.student.findUnique({
      where: { id: parts[1] ?? "" },
      select: {
        firstName: true,
        lastName: true,
        joinedAt: true,
        trialBookedFor: true,
      },
    });
    if (!student) return null;
    const today = utcMidnightOf(new Date());
    const anchorDay = student.trialBookedFor
      ? new Date(
          Date.UTC(
            student.trialBookedFor.getUTCFullYear(),
            student.trialBookedFor.getUTCMonth(),
            student.trialBookedFor.getUTCDate(),
          ),
        )
      : utcMidnightOf(student.joinedAt);
    const trialDays = Math.max(
      1,
      Math.floor((today.getTime() - anchorDay.getTime()) / 86_400_000),
    );
    return {
      templateType,
      recipient: fallbackRecipient,
      tokens: {
        studentName: `${student.firstName} ${student.lastName}`,
        trialDays: String(trialDays),
        appName,
      },
    };
  }

  // INVITE / REMINDER templates have no dojo tokens beyond appName — but
  // they are never sent by current flows, so treat unknown types as
  // non-retryable rather than sending unpersonalised mail.
  return null;
}
