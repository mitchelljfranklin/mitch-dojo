// Client-safe constants and types for the email log. The data-access layer
// (lib/db/email-log.ts) imports from here; client components must too —
// importing the db module from a client component pulls Prisma into the
// browser bundle.

import { isStaleReminderClaim } from "@/lib/email/reminder-claim-state";

export const EMAIL_LOG_STATUSES = ["SENT", "FAILED"] as const;
export type EmailLogStatus = (typeof EMAIL_LOG_STATUSES)[number];

// Every template type the mailer writes (uppercased template names).
export const EMAIL_LOG_TYPES = [
  "INVITE",
  "REMINDER",
  "CLASSREMINDER",
  "PAYMENTREMINDER",
  "TRIALFOLLOWUP",
  "PORTALLINK",
  "BIRTHDAY",
  "BOOKING",
  "BOOKINGSTAFF",
  "CAMPAIGN",
  "RESET",
  "TEST",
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
