"use client";

import { Fragment, useState } from "react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { parseIdParam } from "@/lib/query-params";
import {
  ChevronDown,
  ChevronRight,
  Download,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { Pagination } from "@/components/pagination";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { TableFrame } from "@/components/data-table-shell";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/components/ui/link";
import {
  AUDIT_ACTION_LABELS,
  type AuditLogEntry,
  type AuditLogResult,
} from "@/lib/db/audit-types";
import type { Prisma } from "../../../prisma/generated/prisma/client";
import { formatAuditMetaJson, getAuditEntityHref } from "@/lib/audit-display";

function formatMeta(
  meta: Prisma.JsonValue,
  clarificationLabel: string,
): string {
  if (Array.isArray(meta)) {
    return meta.map(String).join(", ");
  }
  if (!meta || typeof meta !== "object") {
    return String(meta ?? "");
  }
  const record = meta as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof record.decision === "string") {
    const label =
      record.decision === "CLARIFICATION_REQUESTED"
        ? clarificationLabel
        : (record.decision as string).toLowerCase();
    parts.push(label);
  }
  if (typeof record.note === "string" && record.note) {
    parts.push(`"${record.note}"`);
  }
  if (typeof record.status === "string") {
    parts.push(record.status);
  }
  if (typeof record.change === "string") {
    parts.push(record.change.replace(/_/g, " "));
  }
  if (typeof record.newRole === "string") {
    parts.push(record.newRole);
  }
  if (typeof record.message === "string" && record.message) {
    parts.push(record.message);
  }
  return parts.join(" · ") || JSON.stringify(record);
}

type AuditFormProps = {
  result: AuditLogResult;
  actions: string[];
  users: { id: string; name: string }[];
  learningEnabled?: boolean;
};

const ACTION_VARIANT: Record<
  string,
  "default" | "secondary" | "destructive" | "outline"
> = {
  LOGIN: "default",
  LOGOUT: "default",
  SEND_ASSESSMENT: "secondary",
  REVIEW_DECISION: "outline",
  CREATE_USER: "secondary",
  DISABLE_USER: "destructive",
  ENABLE_USER: "default",
  CHANGE_ROLE: "outline",
  RESET_PASSWORD: "destructive",
  API_KEY_CREATED: "secondary",
  API_KEY_REVOKED: "destructive",
  API_KEY_ENABLED: "default",
  API_KEY_DELETED: "destructive",
  CREATE_WEBHOOK: "secondary",
  DELETE_WEBHOOK: "destructive",
  ENABLE_WEBHOOK: "default",
  DISABLE_WEBHOOK: "outline",
  UPDATE_TRUST_CENTER: "secondary",
  UPDATE_SETTINGS: "outline",
};

export function AuditForm({
  result,
  actions,
  users,
  learningEnabled = true,
}: AuditFormProps) {
  const translate = useTranslations("Admin.audit");
  const formatter = useFormatter();
  const { entries, totalCount, page, pageSize } = result;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const searchParams = useSearchParams();
  const rawAction = searchParams.get("action")?.trim() ?? "";
  const selectedAction = actions.includes(rawAction) ? rawAction : "";
  const rawUserId = parseIdParam(searchParams.get("userId") ?? undefined);
  const selectedUserId =
    rawUserId && users.some((user) => user.id === rawUserId) ? rawUserId : "";
  const actionLabel = (action: string) =>
    translate.has(`actions.${action}`)
      ? translate(`actions.${action}`)
      : (AUDIT_ACTION_LABELS[action] ?? action);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const entityLabel = (log: AuditLogEntry) => {
    const key = log.entityId ?? "";
    if (log.entityType === "Setting" && key) {
      if (key.startsWith("agreement.")) return translate("settings.agreement");
      const settingAliases: Record<string, string> = {
        "communications.sample": "communicationsSample",
        "sso.breakGlass": "ssoBreakGlass",
        "email.test": "emailTest",
        "storage.test": "storageTest",
        "email-templates.reset": "emailTemplatesReset",
      };
      const alias = settingAliases[key] ?? key;
      if (!alias.includes(".") && translate.has(`settings.${alias}`)) {
        return translate(`settings.${alias}`);
      }
    }
    return log.entityName ?? translate("deleted");
  };
  const hasFilters =
    Boolean(selectedAction) ||
    Boolean(selectedUserId) ||
    Boolean(searchParams.get("fromDate")) ||
    Boolean(searchParams.get("toDate"));

  return (
    <div className="flex flex-col gap-6">
      <form>
        <FilterBar
          embedded
          trailing={
            <>
              <Button type="submit" size="sm">
                <SlidersHorizontal aria-hidden="true" className="size-4" />
                {translate("filters.filter")}
              </Button>
              {hasFilters ? (
                <Button asChild variant="ghost" size="sm">
                  <NextLink href="/admin/audit">
                    <RotateCcw aria-hidden="true" className="size-4" />
                    {translate("filters.clear")}
                  </NextLink>
                </Button>
              ) : null}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Download aria-hidden="true" className="size-4" />
                    {translate("filters.export")}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem
                    onClick={() => {
                      const params = new URLSearchParams(
                        window.location.search,
                      );
                      params.set("format", "csv");
                      params.delete("tab");
                      const url = `/api/v1/audit?${params.toString()}`;
                      const anchor = document.createElement("a");
                      anchor.href = url;
                      anchor.download = "audit-export.csv";
                      anchor.click();
                    }}
                  >
                    <Download aria-hidden="true" className="size-4" />
                    {translate("filters.allResults")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      const header = "\uFEFFDate,User,Action,Entity,ID\n";
                      const rows = entries
                        .map((log) =>
                          [
                            new Date(log.createdAt).toISOString(),
                            log.user.name,
                            actionLabel(log.action),
                            log.entityType ?? "",
                            log.entityId ?? "",
                          ]
                            .map(
                              (value) =>
                                `"${String(value).replace(/"/g, '""')}"`,
                            )
                            .join(","),
                        )
                        .join("\n");
                      const blob = new Blob([header + rows], {
                        type: "text/csv",
                      });
                      const anchor = document.createElement("a");
                      anchor.href = URL.createObjectURL(blob);
                      anchor.download = "audit-page.csv";
                      anchor.click();
                      URL.revokeObjectURL(anchor.href);
                    }}
                  >
                    <Download aria-hidden="true" className="size-4" />
                    {translate("filters.currentPage")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          }
        >
          <input type="hidden" name="tab" value="audit" />
          <FilterField
            label={translate("filters.action")}
            htmlFor="action"
            className="w-full sm:w-44"
          >
            <AutoSubmitSelect
              name="action"
              defaultValue={selectedAction}
              key={`action-${selectedAction}`}
              emptyOptionLabel={translate("filters.allActions")}
              id="action"
              className="w-full"
              ariaLabel={translate("filters.filterByAction")}
              options={actions.map((action) => ({
                value: action,
                label: actionLabel(action),
              }))}
            />
          </FilterField>
          <FilterField
            label={translate("filters.user")}
            htmlFor="userId"
            className="w-full sm:w-44"
          >
            <AutoSubmitSelect
              name="userId"
              defaultValue={selectedUserId}
              key={`userId-${selectedUserId}`}
              emptyOptionLabel={translate("filters.allUsers")}
              id="userId"
              className="w-full"
              ariaLabel={translate("filters.filterByUser")}
              options={users.map((user) => ({
                value: user.id,
                label: user.name,
              }))}
            />
          </FilterField>
          <FilterField
            label={translate("filters.from")}
            htmlFor="fromDate"
            className="w-full sm:w-40"
          >
            <Input
              id="fromDate"
              name="fromDate"
              type="date"
              key={`from-${searchParams.get("fromDate") ?? ""}`}
              defaultValue={searchParams.get("fromDate") ?? ""}
            />
          </FilterField>
          <FilterField
            label={translate("filters.to")}
            htmlFor="toDate"
            className="w-full sm:w-40"
          >
            <Input
              id="toDate"
              name="toDate"
              type="date"
              key={`to-${searchParams.get("toDate") ?? ""}`}
              defaultValue={searchParams.get("toDate") ?? ""}
            />
          </FilterField>
          <FilterField
            label={translate("filters.rows")}
            htmlFor="auditPageSize"
            className="w-full sm:w-24"
          >
            <AutoSubmitSelect
              name="auditPageSize"
              defaultValue={String(pageSize)}
              key={`size-${pageSize}`}
              id="auditPageSize"
              className="w-full"
              ariaLabel={translate("filters.pageSize")}
              options={[
                { value: "10", label: "10" },
                { value: "25", label: "25" },
                { value: "50", label: "50" },
                { value: "100", label: "100" },
              ]}
            />
          </FilterField>
        </FilterBar>
      </form>

      {entries.length === 0 ? (
        <EmptyState icon="audit" title={translate("empty")} compact />
      ) : (
        <>
          <TableFrame>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{translate("columns.date")}</TableHead>
                  <TableHead>{translate("columns.user")}</TableHead>
                  <TableHead>{translate("columns.action")}</TableHead>
                  <TableHead>{translate("columns.entity")}</TableHead>
                  <TableHead className="text-end">
                    {translate("columns.details")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((log) => {
                  const href =
                    log.entityExists &&
                    (log.entityType !== "LearningPage" || learningEnabled)
                      ? getAuditEntityHref(log.entityType, log.entityId)
                      : null;
                  const expanded = expandedId === log.id;
                  const userLabel = log.user.id
                    ? log.user.name
                    : translate("deletedUser");
                  const detailsId = `audit-meta-${log.id}`;
                  return (
                    <Fragment key={log.id}>
                      <TableRow>
                        <TableCell className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
                          {formatter.dateTime(log.createdAt, {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </TableCell>
                        <TableCell className="font-medium">
                          {userLabel}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={ACTION_VARIANT[log.action] ?? "outline"}
                            className="text-xs"
                          >
                            {actionLabel(log.action)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          <div className="flex flex-col gap-0.5">
                            {href ? (
                              <Link
                                href={href}
                                className="text-primary-text text-xs hover:underline"
                              >
                                {entityLabel(log)}
                              </Link>
                            ) : log.entityType || log.entityId ? (
                              <span className="text-foreground">
                                {entityLabel(log)}
                              </span>
                            ) : (
                              <span>—</span>
                            )}
                            {log.meta ? (
                              <span className="text-muted-foreground/60">
                                {formatMeta(
                                  log.meta,
                                  translate("meta.clarificationRequested"),
                                )}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-end align-top">
                          {log.meta !== null ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2"
                              aria-expanded={expanded}
                              aria-controls={detailsId}
                              aria-label={translate("detailsFor", {
                                user: userLabel,
                                action: actionLabel(log.action),
                              })}
                              onClick={() =>
                                setExpandedId(expanded ? null : log.id)
                              }
                            >
                              {expanded ? (
                                <ChevronDown
                                  aria-hidden="true"
                                  className="size-4"
                                />
                              ) : (
                                <ChevronRight
                                  aria-hidden="true"
                                  className="size-4 rtl:rotate-180"
                                />
                              )}
                              <span className="text-xs">
                                {expanded
                                  ? translate("hideDetails")
                                  : translate("showDetails")}
                              </span>
                            </Button>
                          ) : (
                            <span className="text-muted-foreground text-xs">
                              {translate("noDetails")}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                      {expanded && log.meta !== null ? (
                        <TableRow id={detailsId}>
                          <TableCell colSpan={5} className="bg-muted/30">
                            <pre
                              className="overflow-x-auto font-mono text-xs whitespace-pre-wrap"
                              dir="ltr"
                            >
                              {formatAuditMetaJson(log.meta)}
                            </pre>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableFrame>
          <Pagination
            page={page}
            pageSize={pageSize}
            totalCount={totalCount}
            pageParam="auditPage"
            summary={translate("page", {
              page,
              totalPages,
              count: totalCount,
            })}
          />
        </>
      )}
    </div>
  );
}
