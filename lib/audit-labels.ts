import type { AuditLogEntry } from "@/lib/db/audit-types";
import { AUDIT_ACTION_LABELS } from "@/lib/db/audit-types";

export type AuditLabelTranslate = {
  (key: string, values?: Record<string, string | number>): string;
  has(key: string): boolean;
};

const SETTING_ALIASES: Record<string, string> = {
  "communications.sample": "communicationsSample",
  "sso.breakGlass": "ssoBreakGlass",
  "email.test": "emailTest",
  "storage.test": "storageTest",
  "email-templates.reset": "emailTemplatesReset",
};

export function getAuditActionLabel(
  action: string,
  translate: AuditLabelTranslate,
): string {
  return translate.has(`actions.${action}`)
    ? translate(`actions.${action}`)
    : (AUDIT_ACTION_LABELS[action] ?? action);
}

function getBulkStudentLabel(
  record: Record<string, unknown>,
  translate: AuditLabelTranslate,
): string | null {
  if (typeof record.count !== "number") return null;
  if (typeof record.status === "string") {
    const statusKey = `operational.studentStatus.${record.status}`;
    const status = translate.has(statusKey)
      ? translate(statusKey)
      : record.status;
    return translate("operational.bulkStudentStatus", {
      count: record.count,
      status,
    });
  }
  if (
    Array.isArray(record.disciplines) ||
    Array.isArray(record.disciplineNames)
  ) {
    const names = Array.isArray(record.disciplineNames)
      ? record.disciplineNames.map(String).join(", ")
      : "";
    return translate("operational.bulkStudentDisciplines", {
      count: record.count,
      disciplines: names || translate("operational.disciplinesUpdated"),
    });
  }
  return null;
}

function getOperationalLabel(
  meta: AuditLogEntry["meta"],
  translate: AuditLabelTranslate,
): string | null {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return null;
  const record = meta as Record<string, unknown>;
  const operational = record.operational;
  if (
    typeof operational !== "string" ||
    !translate.has(`operational.${operational}`)
  ) {
    return null;
  }
  if (
    operational === "bulkStudentStatus" ||
    operational === "bulkStudentDisciplines"
  ) {
    return getBulkStudentLabel(record, translate);
  }
  if (operational === "generatedInvoices") {
    const count = typeof record.generated === "number" ? record.generated : 0;
    return translate("operational.generatedInvoices", { count });
  }
  return translate(`operational.${operational}`);
}

export function getAuditUserLabel(
  log: Pick<AuditLogEntry, "user" | "systemActor">,
  translate: AuditLabelTranslate,
): string {
  if (log.user.id) return log.user.name;
  return translate(log.systemActor ? "systemUser" : "deletedUser");
}

export function getAuditEntityLabel(
  log: Pick<AuditLogEntry, "entityType" | "entityId" | "entityName" | "meta">,
  translate: AuditLabelTranslate,
): string {
  const key = log.entityId ?? "";
  if (log.entityType === "Setting" && key) {
    if (key.startsWith("agreement.")) return translate("settings.agreement");
    const alias = SETTING_ALIASES[key] ?? key;
    if (!alias.includes(".") && translate.has(`settings.${alias}`)) {
      return translate(`settings.${alias}`);
    }
  }
  const operational = getOperationalLabel(log.meta, translate);
  if (operational) return operational;
  if (log.meta && typeof log.meta === "object" && !Array.isArray(log.meta)) {
    const record = log.meta as Record<string, unknown>;
    if (log.entityType === "Student" && log.entityId === "bulk") {
      const legacyBulk = getBulkStudentLabel(record, translate);
      if (legacyBulk) return legacyBulk;
    }
    if (log.entityType === "Enrollment" && log.entityId === "bulk") {
      const count = typeof record.count === "number" ? record.count : 1;
      return translate("operational.bulkEnrollment", { count });
    }
    if (log.entityType === "Invoice") {
      const match =
        typeof log.entityId === "string"
          ? /^(\d+)\s+invoice\(s\)$/.exec(log.entityId)
          : null;
      const count =
        match !== null
          ? Number(match[1])
          : typeof record.generated === "number"
            ? record.generated
            : null;
      if (count !== null) {
        return translate("operational.generatedInvoices", { count });
      }
    }
  }
  if (log.entityName) return log.entityName;
  if (log.entityId) return translate("deleted");
  return log.entityType ?? "-";
}
