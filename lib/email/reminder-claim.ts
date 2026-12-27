import { Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { CRON_REMINDER_MAX_ATTEMPTS } from "@/lib/reminder-dedupe";

// A fresh SENDING claim older than this is treated as abandoned (crashed
// worker) and may be retried. Fresh claims block concurrent ticks so a
// check-then-send race can never send the same reminder twice.
export const REMINDER_CLAIM_IN_FLIGHT_MS = 2 * 60_000;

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
  emailType: string;
  recipient: string;
  subject?: string | null;
  sentById?: string | null;
  mode: "manual" | "cron";
  maxAttempts?: number;
  reuseFailedRow?: boolean;
  now?: Date;
}): Promise<ReminderClaimResult> {
  const now = input.now ?? new Date();
  const staleBefore = new Date(now.getTime() - REMINDER_CLAIM_IN_FLIGHT_MS);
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
      const inFlight = logs.some(
        (log) =>
          log.status === "SENDING" &&
          log.sentAt.getTime() > staleBefore.getTime(),
      );
      if (inFlight) return { outcome: "in_flight" };

      const attempts = logs.filter(
        (log) => log.status === "FAILED" || log.status === "SENDING",
      ).length;
      if (attempts >= maxAttempts) return { outcome: "max_attempts" };

      if (input.reuseFailedRow) {
        const failed = logs.find(
          (log) => log.status === "FAILED" || log.status === "SENDING",
        );
        if (failed) {
          await tx.notificationLog.update({
            where: { id: failed.id },
            data: { status: "SENDING", errorMessage: null, sentAt: now },
          });
          return { outcome: "claimed", logId: failed.id };
        }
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
