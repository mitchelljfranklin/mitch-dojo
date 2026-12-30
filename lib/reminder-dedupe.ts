import { prisma } from "@/lib/prisma";
import { isStaleReminderClaim } from "@/lib/email/reminder-claim-state";

// Shared dedupe semantics for reminder emails keyed by NotificationLog
// assessmentId. A SENT row always suppresses further sends. A FAILED row does
// not permanently silence a reminder:
// - manual staff-triggered reminders may be retried immediately (skip only
//   SENT rows; explicit user action is the rate limit);
// - scheduler reminders retry failed sends up to a small bounded number of
//   attempts so a transient SMTP problem recovers without spamming forever.
// Concurrent sends are serialised by claimReminderSend (lib/email/reminder-claim):
// a fresh SENDING claim blocks overlapping ticks while a stale claim is
// retryable.
export const CRON_REMINDER_MAX_ATTEMPTS = 3;

export type ReminderDedupeState = {
  sent: boolean;
  attempts: number;
};

export type ReminderDedupeMode = "manual" | "cron";

export async function loadReminderDedupeStates(
  dedupKeys: readonly string[],
  now: Date = new Date(),
): Promise<Map<string, ReminderDedupeState>> {
  const states = new Map<string, ReminderDedupeState>();
  const keys = [...new Set(dedupKeys)];
  if (keys.length === 0) return states;

  const rows = await prisma.notificationLog.findMany({
    where: { assessmentId: { in: keys } },
    select: { assessmentId: true, status: true, sentAt: true },
  });
  for (const row of rows) {
    if (!row.assessmentId) continue;
    if (isStaleReminderClaim(row.status, row.sentAt, now)) continue;
    const state = states.get(row.assessmentId) ?? {
      sent: false,
      attempts: 0,
    };
    state.attempts += 1;
    if (row.status === "SENT") state.sent = true;
    states.set(row.assessmentId, state);
  }
  return states;
}

export function shouldAttemptReminder(
  state: ReminderDedupeState | undefined,
  mode: ReminderDedupeMode,
): boolean {
  if (state?.sent) return false;
  if (mode === "manual") return true;
  return (state?.attempts ?? 0) < CRON_REMINDER_MAX_ATTEMPTS;
}
