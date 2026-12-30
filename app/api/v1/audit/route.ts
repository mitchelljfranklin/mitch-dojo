import { getTranslations } from "next-intl/server";

import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { parseIdParam } from "@/lib/query-params";
import { exportAuditLogs, listAuditActions } from "@/lib/db/audit";
import {
  getAuditActionLabel,
  getAuditEntityLabel,
  getAuditUserLabel,
} from "@/lib/audit-labels";
import { csvEscape } from "@/lib/utils";

const COLUMNS = ["Date", "User", "Action", "Entity", "ID"];

export async function GET(request: Request) {
  const auth = await requireApiPermission(PERMISSIONS.AUDIT_VIEW);

  if (auth instanceof Response) return auth;
  const translate = await getTranslations("Admin.audit");

  const params = new URL(request.url).searchParams;
  const rawAction = params.get("action")?.trim();
  const action =
    rawAction && listAuditActions().includes(rawAction) ? rawAction : undefined;
  const entries = await exportAuditLogs({
    action,
    userId: parseIdParam(params.get("userId") ?? undefined),
    fromDate: params.get("fromDate") ?? undefined,
    toDate: params.get("toDate") ?? undefined,
  });

  const lines = [COLUMNS.map(csvEscape).join(",")];
  for (const entry of entries) {
    lines.push(
      [
        entry.createdAt.toISOString(),
        getAuditUserLabel(entry, translate),
        getAuditActionLabel(entry.action, translate),
        getAuditEntityLabel(entry, translate),
        entry.entityId ?? "",
      ]
        .map(csvEscape)
        .join(","),
    );
  }

  const csv = "\uFEFF" + lines.join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-export-${date}.csv"`,
    },
  });
}
