import { type Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import {
  parseDateParam,
  parsePageParam,
  parsePageSizeParam,
} from "@/lib/query-params";

import {
  AUDIT_ACTIONS,
  AUDIT_ACTION_LABELS,
  type AuditLogFilters,
  type AuditLogResult,
  type AuditLogEntry,
} from "./audit-types";

export {
  AUDIT_ACTIONS,
  type AuditAction,
  type AuditLogFilters,
  type AuditLogResult,
  type AuditLogEntry,
  AUDIT_ACTION_LABELS,
} from "./audit-types";

export function logAudit(
  userId: string,
  action: string,
  entityType?: string,
  entityId?: string,
  meta?: Prisma.InputJsonValue,
) {
  return prisma.auditLog.create({
    data: { userId, action, entityType, entityId, meta },
  });
}

// Anonymous/system events (public booking form) — no user to attribute.
export function logSystemAudit(
  action: string,
  entityType?: string,
  entityId?: string,
  meta?: Prisma.InputJsonValue,
) {
  return prisma.auditLog.create({
    data: { userId: null, action, entityType, entityId, meta },
  });
}

export function logAuditSafe(
  userId: string,
  action: string,
  entityType?: string,
  entityId?: string,
  meta?: Prisma.InputJsonValue,
): void {
  logAudit(userId, action, entityType, entityId, meta).catch(
    (error: unknown) => {
      console.error(
        `Audit log failed (${action}):`,
        error instanceof Error ? error.message : String(error),
      );
    },
  );
}

export type LatestSettingUpdate = {
  createdAt: Date;
  userName: string | null;
};

export async function getLatestSettingUpdate(
  entityId: string,
): Promise<LatestSettingUpdate | null> {
  const row = await prisma.auditLog.findFirst({
    where: {
      action: "UPDATE_SETTINGS",
      entityType: "Setting",
      entityId,
    },
    select: {
      createdAt: true,
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return null;
  return { createdAt: row.createdAt, userName: row.user?.name ?? null };
}

const DEFAULT_AUDIT_PAGE_SIZE = 10;

function buildAuditLogWhere(
  filters?: AuditLogFilters,
): Prisma.AuditLogWhereInput {
  const where: Prisma.AuditLogWhereInput = {};

  if (filters?.action) {
    where.action = filters.action;
  }

  if (filters?.userId) {
    where.userId = filters.userId;
  }

  if (filters?.fromDate) {
    const fromDate = parseDateParam(filters.fromDate);
    if (fromDate) {
      where.createdAt = {
        ...((where.createdAt as Prisma.DateTimeFilter) ?? {}),
        gte: fromDate,
      };
    }
  }

  if (filters?.toDate) {
    const toDate = parseDateParam(filters.toDate, true);
    if (toDate) {
      if (!where.createdAt) {
        where.createdAt = { lte: toDate };
      } else {
        (where.createdAt as Prisma.DateTimeFilter).lte = toDate;
      }
    }
  }

  return where;
}

async function serializeAuditRows(
  rows: {
    id: string;
    action: string;
    entityType: string | null;
    entityId: string | null;
    meta: Prisma.JsonValue | null;
    createdAt: Date;
    user: { id: string; name: string } | null;
  }[],
): Promise<AuditLogEntry[]> {
  const entityNames = await resolveEntityNames(rows);
  return rows.map((row) => {
    const resolvedName =
      entityNames.get(row.entityType ?? "")?.get(row.entityId ?? "") ?? null;
    return {
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      entityName: resolvedName ?? auditMetaEntityName(row.entityType, row.meta),
      entityExists: resolvedName !== null,
      meta: (row.meta as Prisma.JsonValue) ?? null,
      createdAt: row.createdAt,
      user: row.user ?? { id: "", name: "Deleted user" },
    };
  });
}

export type EntityAuditTrailEntry = {
  id: string;
  action: string;
  label: string;
  meta: Prisma.JsonValue | null;
  createdAt: Date;
  userName: string | null;
};

// Audit timeline for one entity (e.g. an incident report): fetch the latest
// `limit` entries (newest first) then reverse so callers render oldest first
// without dropping recent activity on long-lived records.
export async function listAuditTrailForEntity(
  entityType: string,
  entityId: string,
  limit = 100,
): Promise<EntityAuditTrailEntry[]> {
  const rows = (
    await prisma.auditLog.findMany({
      where: { entityType, entityId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      include: { user: { select: { name: true } } },
    })
  ).reverse();
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    label: AUDIT_ACTION_LABELS[row.action] ?? row.action,
    meta: row.meta ?? null,
    createdAt: row.createdAt,
    userName: row.user?.name ?? null,
  }));
}

export async function listAuditLogs(
  filters?: AuditLogFilters,
): Promise<AuditLogResult> {
  const where = buildAuditLogWhere(filters);
  const page = parsePageParam(filters?.page);
  const pageSize = parsePageSizeParam(
    filters?.pageSize,
    DEFAULT_AUDIT_PAGE_SIZE,
  );

  const [rows, totalCount] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      take: pageSize,
      skip: (page - 1) * pageSize,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { id: true, name: true } } },
    }),
    prisma.auditLog.count({ where }),
  ]);

  const entries = await serializeAuditRows(rows);
  return { entries, totalCount, page, pageSize };
}

export async function exportAuditLogs(
  filters?: AuditLogFilters,
): Promise<AuditLogEntry[]> {
  const rows = await prisma.auditLog.findMany({
    where: buildAuditLogWhere(filters),
    orderBy: { createdAt: "desc" },
    include: { user: { select: { id: true, name: true } } },
  });
  return serializeAuditRows(rows);
}

// Settings saves log the tab key ("general", "operations", …) as the
// entityId — humanise it into a readable name for the audit table.
function humaniseSettingKey(key: string): string {
  const labels: Record<string, string> = {
    general: "General",
    appearance: "Appearance",
    operations: "Operations",
    files: "Files",
    storage: "Storage",
    audit: "Audit log",
    users: "Users",
    roles: "Roles",
  };
  return (
    labels[key] ??
    key.charAt(0).toUpperCase() + key.slice(1).replace(/[-_]/g, " ")
  );
}

function auditMetaEntityName(
  entityType: string | null,
  meta: Prisma.JsonValue | null | undefined,
): string | null {
  if (!entityType || !meta || typeof meta !== "object" || Array.isArray(meta)) {
    return null;
  }
  const record = meta as Record<string, unknown>;
  const nonEmpty = (value: unknown): value is string =>
    typeof value === "string" && value.trim().length > 0;
  if (entityType === "LearningPage" && nonEmpty(record.title)) {
    return record.title;
  }
  if (
    (entityType === "LearnerAccount" || entityType === "LearnerInvite") &&
    nonEmpty(record.email)
  ) {
    return record.email;
  }
  if (entityType === "Household" && nonEmpty(record.name)) {
    return record.name;
  }
  return null;
}

async function resolveEntityNames(
  rows: {
    entityType: string | null;
    entityId: string | null;
    meta?: Prisma.JsonValue | null;
  }[],
): Promise<Map<string, Map<string, string>>> {
  const byType = new Map<string, string[]>();

  for (const row of rows) {
    if (!row.entityType || !row.entityId) continue;
    const list = byType.get(row.entityType) ?? [];
    list.push(row.entityId);
    byType.set(row.entityType, list);
  }

  const result = new Map<string, Map<string, string>>();

  await Promise.all(
    [...byType.entries()].map(async ([type, ids]) => {
      const uniqueIds = [...new Set(ids)];
      const map = new Map<string, string>();

      try {
        if (type === "User") {
          const users = await prisma.user.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const user of users) {
            map.set(user.id, user.name ?? "Deleted user");
          }
        } else if (type === "Role") {
          const roles = await prisma.role.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const role of roles) map.set(role.id, role.name);
        } else if (type === "Student") {
          const students = await prisma.student.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, firstName: true, lastName: true },
          });
          for (const student of students) {
            map.set(student.id, `${student.firstName} ${student.lastName}`);
          }
        } else if (type === "Location") {
          const locations = await prisma.location.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const location of locations) map.set(location.id, location.name);
        } else if (type === "Trainer") {
          const trainers = await prisma.trainer.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const trainer of trainers) map.set(trainer.id, trainer.name);
        } else if (type === "Course") {
          const courses = await prisma.course.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const course of courses) map.set(course.id, course.name);
        } else if (type === "CalendarBreak") {
          const breaks = await prisma.calendarBreak.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const entry of breaks) map.set(entry.id, entry.name);
        } else if (type === "ClassSession") {
          const sessions = await prisma.classSession.findMany({
            where: { id: { in: uniqueIds } },
            select: {
              id: true,
              date: true,
              course: { select: { name: true } },
            },
          });
          for (const session of sessions) {
            map.set(
              session.id,
              `${session.course.name} ${session.date.toISOString().slice(0, 10)}`,
            );
          }
        } else if (type === "BeltRangeEntry") {
          const entries = await prisma.beltRangeEntry.findMany({
            where: { id: { in: uniqueIds } },
            select: {
              id: true,
              name: true,
              discipline: { select: { name: true } },
            },
          });
          for (const entry of entries) {
            map.set(entry.id, `${entry.name} (${entry.discipline.name})`);
          }
        } else if (type === "StudentBelt") {
          const records = await prisma.studentBelt.findMany({
            where: { id: { in: uniqueIds } },
            select: {
              id: true,
              beltName: true,
              student: { select: { firstName: true, lastName: true } },
            },
          });
          for (const record of records) {
            map.set(
              record.id,
              `${record.student.firstName} ${record.student.lastName} — ${record.beltName}`,
            );
          }
        } else if (type === "Incident") {
          const incidents = await prisma.incident.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, title: true },
          });
          for (const incident of incidents) {
            map.set(incident.id, incident.title);
          }
        } else if (type === "Setting") {
          // Settings saves log the tab key as entityId (e.g. "general",
          // "operations") — the key itself is the readable name.
          for (const id of uniqueIds) {
            map.set(id, humaniseSettingKey(id));
          }
        } else if (type === "LearningPage") {
          const pages = await prisma.learningPage.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, title: true },
          });
          for (const page of pages) map.set(page.id, page.title);
        } else if (type === "LearnerAccount") {
          const accounts = await prisma.learnerAccount.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, email: true },
          });
          for (const account of accounts) map.set(account.id, account.email);
        } else if (type === "LearnerInvite") {
          const invites = await prisma.learnerInvite.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, email: true },
          });
          for (const invite of invites) map.set(invite.id, invite.email);
        } else if (type === "Household") {
          const households = await prisma.household.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const household of households) {
            map.set(household.id, household.name);
          }
        } else if (type === "Invoice") {
          const invoices = await prisma.invoice.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, number: true },
          });
          for (const invoice of invoices) {
            map.set(invoice.id, `Invoice #${invoice.number}`);
          }
        } else if (type === "Payment") {
          const invoices = await prisma.invoice.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, number: true },
          });
          for (const invoice of invoices) {
            map.set(invoice.id, `Invoice #${invoice.number}`);
          }
          const payments = await prisma.payment.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, invoice: { select: { number: true } } },
          });
          for (const payment of payments) {
            map.set(payment.id, `Invoice #${payment.invoice.number} payment`);
          }
        } else if (type === "MembershipPlan") {
          const plans = await prisma.membershipPlan.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const plan of plans) map.set(plan.id, plan.name);
        } else if (type === "Enrollment") {
          const enrollments = await prisma.enrollment.findMany({
            where: { id: { in: uniqueIds } },
            select: {
              id: true,
              student: { select: { firstName: true, lastName: true } },
              plan: { select: { name: true } },
            },
          });
          for (const enrollment of enrollments) {
            map.set(
              enrollment.id,
              `${enrollment.student.firstName} ${enrollment.student.lastName} — ${enrollment.plan.name}`,
            );
          }
        } else if (type === "NotificationLog") {
          const logs = await prisma.notificationLog.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, subject: true, sentTo: true, type: true },
          });
          for (const log of logs) {
            map.set(log.id, log.subject || log.sentTo || log.type);
          }
        } else if (type === "Discipline") {
          const disciplines = await prisma.discipline.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const discipline of disciplines) {
            map.set(discipline.id, discipline.name);
          }
        }
      } catch (error: unknown) {
        console.error(
          "[audit] resolveEntityNames failed:",
          error instanceof Error ? error.message : String(error),
        );
        // entity type may have been deleted — just return no names
      }

      result.set(type, map);
    }),
  );

  return result;
}

export function listAuditActions(): string[] {
  return Object.values(AUDIT_ACTIONS);
}
