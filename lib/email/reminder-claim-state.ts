// Shared between server claim logic and client-safe email-log helpers.
// A SENDING reminder claim older than this is treated as abandoned (crashed
// worker) and may be retried; fresh claims block concurrent sends.
export const REMINDER_CLAIM_IN_FLIGHT_MS = 2 * 60_000;

export function isStaleReminderClaim(
  status: string,
  sentAt: Date | string,
  now: Date = new Date(),
): boolean {
  if (status !== "SENDING") return false;
  const sentAtTime =
    sentAt instanceof Date ? sentAt.getTime() : new Date(sentAt).getTime();
  if (!Number.isFinite(sentAtTime)) return true;
  return sentAtTime <= now.getTime() - REMINDER_CLAIM_IN_FLIGHT_MS;
}
