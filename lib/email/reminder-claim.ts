import { Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { CRON_REMINDER_MAX_ATTEMPTS } from "@/lib/reminder-dedupe";
import { isStaleReminderClaim } from "@/lib/email/reminder-claim-state";
import { type EmailLogType } from "@/lib/schemas/email-log";

export { REMINDER_CLAIM_IN_FLIGHT_MS } from "@/lib/email/reminder-claim-state";

export type ReminderResourceKind =
  "invoice" | "student" | "classSession" | "trainerVerification";

export type ReminderClaimOutcome =
  "claimed" | "already_sent" | "in_flight" | "max_attempts" | "missing";

export type ReminderClaimResult = {
  outcome: ReminderClaimOutcome;
  logId?: string;
};

async function lockResource(
  tx: Prisma.TransactionClient,
  kind: ReminderResourceKind,
  id: string,
): Promise<boolean> {
  let rows: { id: string }[];
  switch (kind) {
    case "invoice":
      rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "invoices" WHERE "id" = ${id} FOR UPDATE
      `;
      break;
    case "student":
      rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "students" WHERE "id" = ${id} FOR UPDATE
      `;
      break;
    case "classSession":
      rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "class_sessions" WHERE "id" = ${id} FOR UPDATE
      `;
      break;
    case "trainerVerification":
      rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "trainer_verifications" WHERE "id" = ${id} FOR UPDATE
      `;
      break;
  }
  return rows.length > 0;
}

// Synchronously claims the right to send one reminder email. The resource row
// lock serialises concurrent claim attempts (manual action vs scheduler vs
// overlapping ticks); the NotificationLog row created/updated inside the same
// transaction is the durable in-flight marker that sendEmail updates to
// SENT/FAILED via updateLogId.
export async function claimReminderSend(input: {
  dedupKey: string;
  resourceKind: ReminderResourceKind;
  resourceId: string;
  emailType: EmailLogType;
  recipient: string;
  subject?: string | null;
  sentById?: string | null;
  mode: "manual" | "cron";
  maxAttempts?: number;
  reuseFailedRow?: boolean;
  now?: Date;
}): Promise<ReminderClaimResult> {
  const now = input.now ?? new Date();
  const maxAttempts =
    input.mode === "cron"
      ? (input.maxAttempts ?? CRON_REMINDER_MAX_ATTEMPTS)
      : Number.POSITIVE_INFINITY;

  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await lockResource(
        tx,
        input.resourceKind,
        input.resourceId,
      );
      if (!locked) return { outcome: "missing" };

      const logs = await tx.notificationLog.findMany({
        where: { assessmentId: input.dedupKey },
        orderBy: { sentAt: "desc" },
        select: { id: true, status: true, sentAt: true },
      });
      if (logs.some((log) => log.status === "SENT")) {
        return { outcome: "already_sent" };
      }
      if (
        logs.some(
          (log) =>
            log.status === "SENDING" &&
            !isStaleReminderClaim(log.status, log.sentAt, now),
        )
      ) {
        return { outcome: "in_flight" };
      }

      const staleSending = logs.find((log) =>
        isStaleReminderClaim(log.status, log.sentAt, now),
      );
      // Stale SENDING rows are abandoned claims, not completed attempts, so
      // they do not consume the cron retry budget and can be reclaimed.
      const attempts = logs.filter((log) => log.status === "FAILED").length;
      if (attempts >= maxAttempts) return { outcome: "max_attempts" };

      const reusable = input.reuseFailedRow
        ? (staleSending ?? logs.find((log) => log.status === "FAILED"))
        : staleSending;
      if (reusable) {
        await tx.notificationLog.update({
          where: { id: reusable.id },
          data: {
            status: "SENDING",
            errorMessage: null,
            sentAt: now,
            sentTo: input.recipient,
            subject: input.subject ?? null,
            sentById: input.sentById ?? null,
          },
        });
        return { outcome: "claimed", logId: reusable.id };
      }

      const created = await tx.notificationLog.create({
        data: {
          assessmentId: input.dedupKey,
          type: input.emailType,
          sentTo: input.recipient,
          subject: input.subject ?? null,
          status: "SENDING",
          sentBy: input.sentById
            ? { connect: { id: input.sentById } }
            : undefined,
        },
        select: { id: true },
      });
      return { outcome: "claimed", logId: created.id };
    });
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2025" || error.code === "P2003")
    ) {
      return { outcome: "missing" };
    }
    throw error;
  }
}
