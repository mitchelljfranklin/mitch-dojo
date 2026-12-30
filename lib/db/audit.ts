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
    data: {
      userId: null,
      systemActor: true,
      action,
      entityType,
      entityId,
      meta,
    },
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
    systemActor?: boolean;
    user: { id: string; name: string } | null;
  }[],
): Promise<AuditLogEntry[]> {
  const entityNames = await resolveEntityNames(rows);
  const legacyBeltNames = await resolveLegacyStudentBelts(rows, entityNames);
  return rows.map((row) => {
    const typeNames = entityNames.get(row.entityType ?? "");
    let resolvedName: string | null = null;
    if (row.entityType === "BeltRangeEntry" && row.entityId) {
      const disciplineId = auditMetaString(row.meta, "disciplineId");
      if (disciplineId) {
        const metaName = auditMetaString(row.meta, "name");
        resolvedName =
          typeNames?.get(beltDisciplineKey(row.entityId, disciplineId)) ??
          (metaName
            ? (typeNames?.get(beltDisciplineKey(metaName, disciplineId)) ??
              null)
            : null);
      } else {
        resolvedName = typeNames?.get(row.entityId) ?? null;
      }
    } else {
      resolvedName = typeNames?.get(row.entityId ?? "") ?? null;
    }
    const legacyName = legacyBeltNames.get(row.id) ?? null;
    return {
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      entityName:
        resolvedName ??
        legacyName ??
        auditMetaEntityName(row.entityType, row.meta),
      entityExists: resolvedName !== null || legacyName !== null,
      meta: redactAuditMeta(row.entityType, row.meta),
      createdAt: row.createdAt,
      systemActor: row.systemActor === true,
      user: row.user ?? { id: "", name: "" },
    };
  });
}

const SENSITIVE_AUDIT_META_FIELDS: Record<string, readonly string[]> = {
  Incident: ["title", "closingNote"],
  Household: ["previousNotes"],
};

export function redactAuditMeta(
  entityType: string | null,
  meta: Prisma.JsonValue | null | undefined,
): Prisma.JsonValue | null {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
    return meta ?? null;
  }
  const fields = entityType ? SENSITIVE_AUDIT_META_FIELDS[entityType] : null;
  if (!fields) return meta;
  const copy = { ...(meta as Record<string, Prisma.JsonValue>) };
  let redacted = false;
  for (const field of fields) {
    if (field in copy) {
      delete copy[field];
      redacted = true;
    }
  }
  return redacted ? copy : meta;
}

function auditMetaString(
  meta: Prisma.JsonValue | null | undefined,
  field: string,
): string | null {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return null;
  const value = (meta as Record<string, unknown>)[field];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

// Legacy promotion audit rows stored the belt-range entry id as the entityId;
// resolve those by the student snapshot in metadata so they keep a real name.
async function resolveLegacyStudentBelts(
  rows: {
    id: string;
    entityType: string | null;
    entityId: string | null;
    meta: Prisma.JsonValue | null;
  }[],
  resolvedNames: Map<string, Map<string, string>>,
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const unresolved = rows.flatMap((row) => {
    if (row.entityType !== "StudentBelt" || !row.entityId) return [];
    if (resolvedNames.get("StudentBelt")?.has(row.entityId)) return [];
    const studentId = auditMetaString(row.meta, "studentId");
    return studentId
      ? [{ rowId: row.id, studentId, entityId: row.entityId }]
      : [];
  });
  if (unresolved.length === 0) return result;

  const uniquePairs = new Map<
    string,
    { studentId: string; beltRangeEntryId: string }
  >();
  for (const entry of unresolved) {
    uniquePairs.set(`${entry.studentId}:${entry.entityId}`, {
      studentId: entry.studentId,
      beltRangeEntryId: entry.entityId,
    });
  }
  const pairs = [...uniquePairs.values()];
  const chunkSize = 100;
  const byPair = new Map<string, string>();
  for (let index = 0; index < pairs.length; index += chunkSize) {
    const chunk = pairs.slice(index, index + chunkSize);
    try {
      const records = await prisma.studentBelt.findMany({
        where: {
          OR: chunk.map((pair) => ({
            studentId: pair.studentId,
            beltRangeEntryId: pair.beltRangeEntryId,
          })),
        },
        select: {
          studentId: true,
          beltRangeEntryId: true,
          beltName: true,
          student: { select: { firstName: true, lastName: true } },
        },
      });
      for (const record of records) {
        if (!record.beltRangeEntryId) continue;
        byPair.set(
          `${record.studentId}:${record.beltRangeEntryId}`,
          `${record.student.firstName} ${record.student.lastName} — ${record.beltName}`,
        );
      }
    } catch (error: unknown) {
      console.error(
        "[audit] resolveLegacyStudentBelts failed:",
        error instanceof Error ? error.message : String(error),
      );
    }
  }
  for (const entry of unresolved) {
    const label = byPair.get(`${entry.studentId}:${entry.entityId}`);
    if (label) result.set(entry.rowId, label);
  }
  return result;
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
    meta: redactAuditMeta(row.entityType, row.meta),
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
  if (nonEmpty(record.label)) {
    return record.label;
  }
  if (entityType === "LearningPage" && nonEmpty(record.title)) {
    return record.title;
  }
  if (entityType === "User") {
    if (nonEmpty(record.name)) return record.name;
    if (nonEmpty(record.email)) return record.email;
  }
  if (entityType === "Trainer") {
    if (nonEmpty(record.trainerName)) return record.trainerName;
    if (nonEmpty(record.name)) return record.name;
  }
  if (
    (entityType === "LearnerAccount" || entityType === "LearnerInvite") &&
    nonEmpty(record.email)
  ) {
    return record.email;
  }
  if (entityType === "Household") {
    for (const candidate of [record.name, record.created, record.updated]) {
      if (nonEmpty(candidate)) return candidate;
    }
  }
  if (
    (entityType === "Discipline" ||
      entityType === "MembershipPlan" ||
      entityType === "BeltRangeEntry" ||
      entityType === "VerificationType") &&
    nonEmpty(record.name)
  ) {
    return record.name;
  }
  if (entityType === "Enrollment" && nonEmpty(record.planName)) {
    return record.planName;
  }
  if (entityType === "Invoice") {
    if (typeof record.number === "number") {
      return `Invoice #${record.number}`;
    }
    if (nonEmpty(record.number)) {
      return `Invoice #${record.number}`;
    }
    if (typeof record.generated === "number") {
      return `${record.generated} invoice(s)`;
    }
  }
  if (entityType === "EmailCampaign" && nonEmpty(record.subject)) {
    return record.subject;
  }
  return null;
}

const BELT_DISCIPLINE_KEY_SEPARATOR = "\u0000";

function beltDisciplineKey(name: string, disciplineId: string): string {
  return `${name}${BELT_DISCIPLINE_KEY_SEPARATOR}${disciplineId}`;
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
          const normalizedEmails = uniqueIds
            .filter((id) => id.includes("@"))
            .map((id) => id.toLowerCase());
          const users = await prisma.user.findMany({
            where: {
              OR: [
                { id: { in: uniqueIds } },
                ...normalizedEmails.map((email) => ({
                  email: { equals: email, mode: "insensitive" as const },
                })),
              ],
            },
            select: { id: true, name: true, email: true },
          });
          for (const user of users) {
            const label = user.name ?? "Deleted user";
            map.set(user.id, label);
            map.set(user.email, label);
            map.set(user.email.toLowerCase(), label);
          }
          for (const id of uniqueIds) {
            if (id.includes("@") && map.has(id.toLowerCase())) {
              map.set(id, map.get(id.toLowerCase())!);
            }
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
          const metaNames = rows
            .filter((row) => row.entityType === "BeltRangeEntry")
            .map((row) => auditMetaString(row.meta, "name"))
            .filter((name): name is string => Boolean(name));
          const nameLookup = [...new Set([...uniqueIds, ...metaNames])];
          const entries = await prisma.beltRangeEntry.findMany({
            where: {
              OR: [{ id: { in: uniqueIds } }, { name: { in: nameLookup } }],
            },
            select: {
              id: true,
              name: true,
              disciplineId: true,
              discipline: { select: { name: true } },
            },
          });
          const byName = new Map<string, string[]>();
          for (const entry of entries) {
            const label = `${entry.name} (${entry.discipline.name})`;
            map.set(entry.id, label);
            map.set(beltDisciplineKey(entry.id, entry.disciplineId), label);
            map.set(beltDisciplineKey(entry.name, entry.disciplineId), label);
            const labels = byName.get(entry.name) ?? [];
            labels.push(label);
            byName.set(entry.name, labels);
          }
          for (const [name, labels] of byName) {
            if (labels.length === 1) map.set(name, labels[0]!);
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
          const invoiceNumbers = uniqueIds
            .map((id) => /^#(\d+)$/.exec(id)?.[1])
            .filter((number): number is string => Boolean(number))
            .map((number) => Number(number));
          const invoices = await prisma.invoice.findMany({
            where: {
              OR: [
                { id: { in: uniqueIds } },
                ...(invoiceNumbers.length > 0
                  ? [{ number: { in: invoiceNumbers } }]
                  : []),
              ],
            },
            select: { id: true, number: true },
          });
          for (const invoice of invoices) {
            const label = `Invoice #${invoice.number}`;
            map.set(invoice.id, label);
            map.set(`#${invoice.number}`, label);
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
            where: {
              OR: [{ id: { in: uniqueIds } }, { name: { in: uniqueIds } }],
            },
            select: { id: true, name: true },
          });
          for (const plan of plans) {
            map.set(plan.id, plan.name);
            map.set(plan.name, plan.name);
          }
        } else if (type === "Enrollment") {
          const enrollments = await prisma.enrollment.findMany({
            where: {
              OR: [
                { id: { in: uniqueIds } },
                { planId: { in: uniqueIds } },
                { studentId: { in: uniqueIds } },
              ],
            },
            select: {
              id: true,
              studentId: true,
              planId: true,
              student: { select: { firstName: true, lastName: true } },
              plan: { select: { name: true } },
            },
          });
          for (const enrollment of enrollments) {
            const studentName = `${enrollment.student.firstName} ${enrollment.student.lastName}`;
            map.set(enrollment.id, `${studentName} — ${enrollment.plan.name}`);
            if (!map.has(enrollment.planId)) {
              map.set(enrollment.planId, enrollment.plan.name);
            }
            if (!map.has(enrollment.studentId)) {
              map.set(enrollment.studentId, studentName);
            }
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
            where: {
              OR: [{ id: { in: uniqueIds } }, { name: { in: uniqueIds } }],
            },
            select: { id: true, name: true },
          });
          for (const discipline of disciplines) {
            map.set(discipline.id, discipline.name);
            map.set(discipline.name, discipline.name);
          }
        } else if (type === "VerificationType") {
          const verificationTypes = await prisma.verificationType.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const verificationType of verificationTypes) {
            map.set(verificationType.id, verificationType.name);
          }
        } else if (type === "GradingEvent") {
          const events = await prisma.gradingEvent.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, name: true },
          });
          for (const event of events) map.set(event.id, event.name);
        } else if (type === "EmailCampaign") {
          const campaigns = await prisma.emailCampaign.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true, subject: true },
          });
          for (const campaign of campaigns) {
            map.set(campaign.id, campaign.subject);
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
