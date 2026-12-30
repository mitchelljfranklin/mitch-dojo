import { type Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { REMINDER_CLAIM_IN_FLIGHT_MS } from "@/lib/email/reminder-claim-state";
import {
  parseDateParam,
  parsePageParam,
  parsePageSizeParam,
} from "@/lib/query-params";
import {
  EMAIL_LOG_STATUSES,
  EMAIL_LOG_TYPES,
  type EmailLogEntry,
} from "@/lib/schemas/email-log";

// Email log (NotificationLog) listing for the Settings → Email log tab.
// Rows are written pessimistically as FAILED by the mailer and flipped to
// SENT on success; retry reuses the same row via updateLogId.

export {
  EMAIL_LOG_STATUSES,
  EMAIL_LOG_TYPES,
  type EmailLogEntry,
  type EmailLogStatus,
  type EmailLogType,
} from "@/lib/schemas/email-log";

export type EmailLogFilters = {
  status?: string;
  type?: string;
  recipient?: string;
  fromDate?: string;
  toDate?: string;
};

export type EmailLogBaseFilters = Omit<EmailLogFilters, "status">;

function buildEmailLogWhere(
  filters: EmailLogFilters,
): Prisma.NotificationLogWhereInput {
  const where: Prisma.NotificationLogWhereInput = {};
  if (
    filters.status &&
    (EMAIL_LOG_STATUSES as readonly string[]).includes(filters.status)
  ) {
    where.status = filters.status;
  }
  if (
    filters.type &&
    (EMAIL_LOG_TYPES as readonly string[]).includes(filters.type)
  ) {
    where.type = filters.type;
  }
  if (filters.recipient && filters.recipient.trim().length > 0) {
    where.sentTo = {
      contains: filters.recipient.trim(),
      mode: "insensitive",
    };
  }
  const from = parseDateParam(filters.fromDate);
  if (from) where.sentAt = { ...(where.sentAt as object), gte: from };
  const to = parseDateParam(filters.toDate, true);
  if (to) where.sentAt = { ...(where.sentAt as object), lte: to };
  return where;
}

export async function listEmailLogs(
  filters: EmailLogFilters,
  page = 1,
  pageSize = 10,
): Promise<{ rows: EmailLogEntry[]; total: number }> {
  const where = buildEmailLogWhere(filters);

  const safePage = parsePageParam(page);
  const safePageSize = parsePageSizeParam(pageSize, 10);

  const [rows, total] = await Promise.all([
    prisma.notificationLog.findMany({
      where,
      include: { sentBy: { select: { name: true } } },
      orderBy: { sentAt: "desc" },
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
    }),
    prisma.notificationLog.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      type: row.type,
      sentTo: row.sentTo,
      subject: row.subject,
      status: row.status,
      errorMessage: row.errorMessage,
      sentAt: row.sentAt,
      dedupKey: row.assessmentId,
      sentByName: row.sentBy?.name ?? "System",
    })),
    total,
  };
}

export async function getEmailLogById(id: string) {
  const row = await prisma.notificationLog.findUnique({
    where: { id },
    include: { sentBy: { select: { name: true } } },
  });
  if (!row) return null;
  return {
    id: row.id,
    type: row.type,
    sentTo: row.sentTo,
    status: row.status,
    errorMessage: row.errorMessage,
    sentAt: row.sentAt,
    dedupKey: row.assessmentId,
    sentByName: row.sentBy?.name ?? "System",
  };
}

// Failed emails in the last 24 hours — powers the dashboard attention chip.
export async function getFailedEmailCount(
  now: Date = new Date(),
): Promise<number> {
  const since = new Date(now.getTime() - 86_400_000);
  return prisma.notificationLog.count({
    where: { status: "FAILED", sentAt: { gte: since } },
  });
}

export type EmailLogSummary = {
  failedLast24h: number;
  failedTotal: number;
  sentTotal: number;
};

export async function getEmailLogSummary(
  now: Date = new Date(),
): Promise<EmailLogSummary> {
  const [failedLast24h, failedTotal, sentTotal] = await Promise.all([
    getFailedEmailCount(now),
    prisma.notificationLog.count({ where: { status: "FAILED" } }),
    prisma.notificationLog.count({ where: { status: "SENT" } }),
  ]);
  return { failedLast24h, failedTotal, sentTotal };
}

// Atomically takes ownership of a retryable log row (FAILED, or a SENDING
// claim abandoned by a crashed worker) before regenerating tokens or sending.
// Returns false when another retry/scheduler already owns the row.
export async function claimEmailLogRetry(input: {
  id: string;
  sentById?: string;
  now?: Date;
}): Promise<boolean> {
  const now = input.now ?? new Date();
  const staleBefore = new Date(now.getTime() - REMINDER_CLAIM_IN_FLIGHT_MS);
  const result = await prisma.notificationLog.updateMany({
    where: {
      id: input.id,
      OR: [
        { status: "FAILED" },
        { status: "SENDING", sentAt: { lte: staleBefore } },
      ],
    },
    data: {
      status: "SENDING",
      errorMessage: null,
      sentAt: now,
      sentById: input.sentById ?? null,
    },
  });
  return result.count === 1;
}

export async function releaseEmailLogRetry(
  id: string,
  errorMessage: string,
): Promise<void> {
  await prisma.notificationLog.updateMany({
    where: { id, status: "SENDING" },
    data: { status: "FAILED", errorMessage },
  });
}

export type EmailLogStatusCounts = {
  all: number;
  failed: number;
  sent: number;
};

export async function getEmailLogStatusCounts(
  filters: EmailLogBaseFilters,
): Promise<EmailLogStatusCounts> {
  const base = buildEmailLogWhere(filters);
  const [all, failed, sent] = await Promise.all([
    prisma.notificationLog.count({ where: base }),
    prisma.notificationLog.count({ where: { ...base, status: "FAILED" } }),
    prisma.notificationLog.count({ where: { ...base, status: "SENT" } }),
  ]);
  return { all, failed, sent };
}
