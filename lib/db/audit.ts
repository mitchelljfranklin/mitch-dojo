import { type Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import {
  parseDateParam,
  parsePageParam,
  parsePageSizeParam,
} from "@/lib/query-params";

import {
  AUDIT_ACTION_LABELS,
  type AuditLogFilters,
  type AuditLogResult,
  type AuditLogEntry,
} from "./audit-types";

export {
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
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    entityName:
      entityNames.get(row.entityType ?? "")?.get(row.entityId ?? "") ?? null,
    meta: (row.meta as Prisma.JsonValue) ?? null,
    createdAt: row.createdAt,
    user: row.user ?? { id: "", name: "Deleted user" },
  }));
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

async function resolveEntityNames(
  rows: { entityType: string | null; entityId: string | null }[],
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

export const AUDIT_ACTIONS = {
  LOGIN: "LOGIN",
  CREATE_USER: "CREATE_USER",
  DISABLE_USER: "DISABLE_USER",
  ENABLE_USER: "ENABLE_USER",
  CHANGE_ROLE: "CHANGE_ROLE",
  RESET_PASSWORD: "RESET_PASSWORD",
  UPDATE_SETTINGS: "UPDATE_SETTINGS",
  CREATE_ROLE: "CREATE_ROLE",
  UPDATE_ROLE: "UPDATE_ROLE",
  DELETE_ROLE: "DELETE_ROLE",
  DUPLICATE_ROLE: "DUPLICATE_ROLE",
  DELETE_USER: "DELETE_USER",
  UPDATE_PROFILE: "UPDATE_PROFILE",
  CREATE_STUDENT: "CREATE_STUDENT",
  UPDATE_STUDENT: "UPDATE_STUDENT",
  DELETE_STUDENT: "DELETE_STUDENT",
  UPDATE_STUDENT_STATUS: "UPDATE_STUDENT_STATUS",
  IMPORT_STUDENT: "IMPORT_STUDENT",
  CREATE_LOCATION: "CREATE_LOCATION",
  UPDATE_LOCATION: "UPDATE_LOCATION",
  DELETE_LOCATION: "DELETE_LOCATION",
  CREATE_TRAINER: "CREATE_TRAINER",
  UPDATE_TRAINER: "UPDATE_TRAINER",
  DELETE_TRAINER: "DELETE_TRAINER",
  CREATE_COURSE: "CREATE_COURSE",
  UPDATE_COURSE: "UPDATE_COURSE",
  DELETE_COURSE: "DELETE_COURSE",
  CREATE_CALENDAR_BREAK: "CREATE_CALENDAR_BREAK",
  UPDATE_CALENDAR_BREAK: "UPDATE_CALENDAR_BREAK",
  DELETE_CALENDAR_BREAK: "DELETE_CALENDAR_BREAK",
  UPDATE_SESSION_STATUS: "UPDATE_SESSION_STATUS",
  UPDATE_ATTENDANCE: "UPDATE_ATTENDANCE",
  IMPORT_ATTENDANCE: "IMPORT_ATTENDANCE",
  IMPORT_BELT_HISTORY: "IMPORT_BELT_HISTORY",
  CREATE_DISCIPLINE: "CREATE_DISCIPLINE",
  DELETE_DISCIPLINE: "DELETE_DISCIPLINE",
  CREATE_BELT_LEVEL: "CREATE_BELT_LEVEL",
  UPDATE_BELT_LEVEL: "UPDATE_BELT_LEVEL",
  DELETE_BELT_LEVEL: "DELETE_BELT_LEVEL",
  RECORD_PROMOTION: "RECORD_PROMOTION",
  DELETE_PROMOTION: "DELETE_PROMOTION",
  ADD_GRADING_CANDIDATE: "ADD_GRADING_CANDIDATE",
  CREATE_GRADING_EVENT: "CREATE_GRADING_EVENT",
  UPDATE_GRADING_EVENT: "UPDATE_GRADING_EVENT",
  SEND_GRADING_INVITES: "SEND_GRADING_INVITES",
  SEND_BIRTHDAY_WISH: "SEND_BIRTHDAY_WISH",
  CREATE_MEMBERSHIP_PLAN: "CREATE_MEMBERSHIP_PLAN",
  UPDATE_MEMBERSHIP_PLAN: "UPDATE_MEMBERSHIP_PLAN",
  DELETE_MEMBERSHIP_PLAN: "DELETE_MEMBERSHIP_PLAN",
  CREATE_ENROLLMENT: "CREATE_ENROLLMENT",
  END_ENROLLMENT: "END_ENROLLMENT",
  PAUSE_ENROLLMENT: "PAUSE_ENROLLMENT",
  RESUME_ENROLLMENT: "RESUME_ENROLLMENT",
  CREATE_INVOICE: "CREATE_INVOICE",
  VOID_INVOICE: "VOID_INVOICE",
  RECORD_PAYMENT: "RECORD_PAYMENT",
  DELETE_PAYMENT: "DELETE_PAYMENT",
  GENERATE_INVOICES: "GENERATE_INVOICES",
  SEND_PAYMENT_REMINDER: "SEND_PAYMENT_REMINDER",
  WEBSITE_BOOKING: "WEBSITE_BOOKING",
  UPDATE_TRIAL_STAGE: "UPDATE_TRIAL_STAGE",
  SEND_PORTAL_LINK: "SEND_PORTAL_LINK",
  SEND_LEARNER_INVITE: "SEND_LEARNER_INVITE",
  REVOKE_LEARNER_INVITE: "REVOKE_LEARNER_INVITE",
  ACCEPT_LEARNER_INVITE: "ACCEPT_LEARNER_INVITE",
  DISABLE_LEARNER_ACCOUNT: "DISABLE_LEARNER_ACCOUNT",
  ENABLE_LEARNER_ACCOUNT: "ENABLE_LEARNER_ACCOUNT",
  DELETE_LEARNER_ACCOUNT: "DELETE_LEARNER_ACCOUNT",
  CHANGE_LEARNER_PASSWORD: "CHANGE_LEARNER_PASSWORD",
  RESET_LEARNER_PASSWORD: "RESET_LEARNER_PASSWORD",
  CREATE_LEARNING_PAGE: "CREATE_LEARNING_PAGE",
  UPDATE_LEARNING_PAGE: "UPDATE_LEARNING_PAGE",
  PUBLISH_LEARNING_PAGE: "PUBLISH_LEARNING_PAGE",
  UNPUBLISH_LEARNING_PAGE: "UNPUBLISH_LEARNING_PAGE",
  DELETE_LEARNING_PAGE: "DELETE_LEARNING_PAGE",
  SET_LEARNING_HOME: "SET_LEARNING_HOME",
  MOVE_LEARNING_PAGE: "MOVE_LEARNING_PAGE",
  CLEANUP_LEARNING_ASSETS: "CLEANUP_LEARNING_ASSETS",
  RETRY_EMAIL_SEND: "RETRY_EMAIL_SEND",
  CREATE_CAMPAIGN: "CREATE_CAMPAIGN",
  QUEUE_CAMPAIGN: "QUEUE_CAMPAIGN",
  SEND_CAMPAIGN: "SEND_CAMPAIGN",
  RECORD_AGREEMENT: "RECORD_AGREEMENT",
  SEND_AGREEMENT_REMINDER: "SEND_AGREEMENT_REMINDER",
  CREATE_INCIDENT: "CREATE_INCIDENT",
  UPDATE_INCIDENT: "UPDATE_INCIDENT",
  CLOSE_INCIDENT: "CLOSE_INCIDENT",
  REOPEN_INCIDENT: "REOPEN_INCIDENT",
  DELETE_INCIDENT: "DELETE_INCIDENT",
  UPDATE_PORTAL_CONTACT: "UPDATE_PORTAL_CONTACT",
  UPDATE_EMAIL_PREFERENCE: "UPDATE_EMAIL_PREFERENCE",
  IMPORT_ENROLLMENT: "IMPORT_ENROLLMENT",
  CREATE_VERIFICATION_TYPE: "CREATE_VERIFICATION_TYPE",
  UPDATE_VERIFICATION_TYPE: "UPDATE_VERIFICATION_TYPE",
  DELETE_VERIFICATION_TYPE: "DELETE_VERIFICATION_TYPE",
  RECORD_VERIFICATION: "RECORD_VERIFICATION",
  DELETE_VERIFICATION: "DELETE_VERIFICATION",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export function listAuditActions(): string[] {
  return Object.values(AUDIT_ACTIONS);
}
