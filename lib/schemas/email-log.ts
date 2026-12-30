// Client-safe constants and types for the email log. The data-access layer
// (lib/db/email-log.ts) imports from here; client components must too —
// importing the db module from a client component pulls Prisma into the
// browser bundle.

import { isStaleReminderClaim } from "@/lib/email/reminder-claim-state";

export const EMAIL_LOG_STATUSES = ["SENT", "FAILED"] as const;
export type EmailLogStatus = (typeof EMAIL_LOG_STATUSES)[number];

// Every template type the mailer writes, mapped to its NotificationLog type.
export const EMAIL_TEMPLATE_LOG_TYPES = {
  invite: "INVITE",
  reminder: "REMINDER",
  classReminder: "CLASSREMINDER",
  paymentReminder: "PAYMENTREMINDER",
  birthday: "BIRTHDAY",
  booking: "BOOKING",
  bookingStaff: "BOOKINGSTAFF",
  gradingInvite: "GRADINGINVITE",
  trialFollowUp: "TRIALFOLLOWUP",
  portalLink: "PORTALLINK",
  agreementReminder: "AGREEMENTREMINDER",
  verificationReminder: "VERIFICATIONREMINDER",
  reset: "RESET",
} as const;
export type EmailTemplateType = keyof typeof EMAIL_TEMPLATE_LOG_TYPES;

// Non-template sends (campaigns, SMTP tests, learner-portal auth emails).
export const SYSTEM_EMAIL_LOG_TYPES = [
  "CAMPAIGN",
  "TEST",
  "LEARNER_INVITE",
  "LEARNER_MAGIC_LINK",
  "LEARNER_PASSWORD_RESET",
] as const;

// Single catalog for filters, labels, and every NotificationLog writer.
export const EMAIL_LOG_TYPES = [
  ...Object.values(EMAIL_TEMPLATE_LOG_TYPES),
  ...SYSTEM_EMAIL_LOG_TYPES,
] as const;
export type EmailLogType = (typeof EMAIL_LOG_TYPES)[number];

// Types the retry action can rebuild tokens for from their dedup key.
export const RETRYABLE_EMAIL_LOG_TYPES = new Set<string>([
  "PORTALLINK",
  "CLASSREMINDER",
  "PAYMENTREMINDER",
  "BIRTHDAY",
  "TRIALFOLLOWUP",
  "TEST",
]);

export type EmailLogNonRetryableReason = "reset" | "booking" | "unsupported";

export function isRetryableEmailLogStatus(
  log: { status: string; sentAt: Date | string },
  now: Date = new Date(),
): boolean {
  return (
    log.status === "FAILED" || isStaleReminderClaim(log.status, log.sentAt, now)
  );
}

export function isRetryableEmailLogEntry(
  log: Pick<EmailLogEntry, "type" | "status" | "sentAt">,
  now: Date = new Date(),
): boolean {
  return (
    isRetryableEmailLogStatus(log, now) &&
    RETRYABLE_EMAIL_LOG_TYPES.has(log.type)
  );
}

export function emailLogNonRetryableReason(
  type: string,
): EmailLogNonRetryableReason | null {
  if (RETRYABLE_EMAIL_LOG_TYPES.has(type)) return null;
  if (type === "RESET") return "reset";
  if (type === "BOOKING") return "booking";
  return "unsupported";
}

export type EmailLogEntry = {
  id: string;
  type: string;
  sentTo: string;
  subject: string | null;
  status: string;
  errorMessage: string | null;
  sentAt: Date;
  dedupKey: string | null;
  sentByName: string;
};
