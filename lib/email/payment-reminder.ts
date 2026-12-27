import { randomUUID } from "node:crypto";

import { sendEmail } from "@/lib/email/mailer";
import { computeInvoiceFinancials } from "@/lib/db/memberships";
import { prisma } from "@/lib/prisma";
import { getEmailSettings, getOrganizationSettings } from "@/lib/settings";
import { formatDateUtc } from "@/lib/utils";

export function resolveEmailRecipient(student: {
  email: string | null;
  guardianEmail: string | null;
}): string | null {
  return student.email?.trim() || student.guardianEmail?.trim() || null;
}

// Manual reminders get their own dedup namespace so sending one from the UI
// never consumes the scheduler's payment-due / payment-overdue keys. Each
// submit gets a unique nonce (a second reminder later is allowed); duplicate
// concurrent clicks are prevented by the action's per-invoice rate limit, and
// a failed send can be retried once that window passes.
export function manualPaymentReminderDedupKey(
  invoiceId: string,
  sentAt: Date,
  nonce: string = randomUUID(),
): string {
  return `payment-manual:${invoiceId}:${sentAt.getTime()}:${nonce}`;
}

export function buildPaymentReminderTokens(input: {
  studentName: string;
  invoiceNumber: number;
  dueDate: Date;
  appName: string;
  locale: string;
}): Record<string, string> {
  return {
    studentName: input.studentName,
    invoiceNumber: String(input.invoiceNumber),
    dueDate: formatDateUtc(input.dueDate, input.locale),
    appName: input.appName,
  };
}

export type ManualPaymentReminderOutcome =
  | "sent"
  | "not_found"
  | "not_open"
  | "no_balance"
  | "no_recipient"
  | "smtp_not_configured"
  | "failed";

export type ManualPaymentReminderResult = {
  outcome: ManualPaymentReminderOutcome;
  dedupKey?: string;
};

export async function sendManualPaymentReminder(
  invoiceId: string,
  options: { sentById: string; now?: Date },
): Promise<ManualPaymentReminderResult> {
  const emailSettings = await getEmailSettings();
  if (!emailSettings.smtpHost) {
    return { outcome: "smtp_not_configured" };
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      student: {
        select: {
          firstName: true,
          lastName: true,
          email: true,
          guardianEmail: true,
        },
      },
      items: { select: { quantity: true, unitPriceCents: true } },
      payments: { select: { amountCents: true } },
    },
  });
  if (!invoice) return { outcome: "not_found" };
  if (invoice.status !== "OPEN") return { outcome: "not_open" };
  if (computeInvoiceFinancials(invoice).balanceCents <= 0) {
    return { outcome: "no_balance" };
  }

  const recipient = resolveEmailRecipient(invoice.student);
  if (!recipient) return { outcome: "no_recipient" };

  const { name: appName, defaultLocale } = await getOrganizationSettings();
  const sentAt = options.now ?? new Date();
  const dedupKey = manualPaymentReminderDedupKey(invoiceId, sentAt);

  const result = await sendEmail(
    recipient,
    "paymentReminder",
    buildPaymentReminderTokens({
      studentName: `${invoice.student.firstName} ${invoice.student.lastName}`,
      invoiceNumber: invoice.number,
      dueDate: invoice.dueDate,
      appName,
      locale: defaultLocale,
    }),
    { assessmentId: dedupKey, sentById: options.sentById },
  );

  return {
    outcome: result.ok ? "sent" : "failed",
    dedupKey,
  };
}
