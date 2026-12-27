"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { RotateCcw, SlidersHorizontal } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { Pagination } from "@/components/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { TableFrame } from "@/components/data-table-shell";
import {
  retryEmailSendAction,
  type EmailRetryState,
} from "@/lib/actions/email-log";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  EMAIL_LOG_STATUSES,
  EMAIL_LOG_TYPES,
  RETRYABLE_EMAIL_LOG_TYPES,
  type EmailLogEntry,
  type EmailLogType,
} from "@/lib/schemas/email-log";

// Single-use links and one-off confirmations that cannot be replayed — the
// UI hides their retry button (the server action refuses them too). Booking
// confirmations are one-per-booking: their tokens (chosen class/date) only
// exist in the prospect's free-text notes, so a retry would re-send with
// blank class details.
function isRetryable(log: EmailLogEntry): boolean {
  return log.status === "FAILED" && RETRYABLE_EMAIL_LOG_TYPES.has(log.type);
}

type EmailLogFormProps = {
  result: { rows: EmailLogEntry[]; total: number };
  filters: {
    emailStatus: string;
    emailType: string;
    emailRecipient: string;
    emailFrom: string;
    emailTo: string;
  };
  page: number;
  pageSize: number;
  canRetry: boolean;
};

type RetryState = EmailRetryState | undefined;

export function EmailLogForm({
  result,
  filters,
  page,
  pageSize,
  canRetry,
}: EmailLogFormProps) {
  const translate = useTranslations("Admin.emailLog");
  const totalPages = Math.max(1, Math.ceil(result.total / pageSize));
  const filterEntries = Object.entries(filters).filter(
    ([, value]) => value && value.length > 0,
  );

  return (
    <div className="flex flex-col gap-4">
      <form>
        <FilterBar
          embedded
          trailing={
            <>
              <Button type="submit" size="sm" variant="outline">
                <SlidersHorizontal aria-hidden="true" className="size-4" />
                {translate("filters.filter")}
              </Button>
              {filterEntries.length > 0 ? (
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/email-log">
                    <RotateCcw aria-hidden="true" className="size-4" />
                    {translate("filters.clear")}
                  </Link>
                </Button>
              ) : null}
            </>
          }
        >
          <FilterField
            label={translate("filters.status")}
            htmlFor="email-status"
            className="w-full sm:w-40"
          >
            <AutoSubmitSelect
              key={`status-${filters.emailStatus}`}
              name="emailStatus"
              id="email-status"
              defaultValue={filters.emailStatus || "ALL"}
              className="w-full"
              options={[
                { value: "ALL", label: translate("filters.allStatuses") },
                ...EMAIL_LOG_STATUSES.map((status) => ({
                  value: status,
                  label:
                    status === "SENT"
                      ? translate("filters.sent")
                      : translate("filters.failed"),
                })),
              ]}
            />
          </FilterField>
          <FilterField
            label={translate("filters.type")}
            htmlFor="email-type"
            className="w-full sm:w-44"
          >
            <AutoSubmitSelect
              key={`type-${filters.emailType}`}
              name="emailType"
              id="email-type"
              defaultValue={filters.emailType || "ALL"}
              className="w-full"
              options={[
                { value: "ALL", label: translate("filters.allTypes") },
                ...EMAIL_LOG_TYPES.map((type) => ({
                  value: type,
                  label: translate(`types.${type}`),
                })),
              ]}
            />
          </FilterField>
          <FilterField
            label={translate("filters.recipient")}
            htmlFor="email-recipient"
            className="w-full sm:w-44"
          >
            <Input
              key={`recipient-${filters.emailRecipient}`}
              id="email-recipient"
              name="emailRecipient"
              defaultValue={filters.emailRecipient}
              placeholder={translate("filters.recipientPlaceholder")}
            />
          </FilterField>
          <FilterField
            label={translate("filters.from")}
            htmlFor="email-from"
            className="w-full sm:w-40"
          >
            <Input
              key={`from-${filters.emailFrom}`}
              id="email-from"
              name="emailFrom"
              type="date"
              defaultValue={filters.emailFrom}
            />
          </FilterField>
          <FilterField
            label={translate("filters.to")}
            htmlFor="email-to"
            className="w-full sm:w-40"
          >
            <Input
              key={`to-${filters.emailTo}`}
              id="email-to"
              name="emailTo"
              type="date"
              defaultValue={filters.emailTo}
            />
          </FilterField>
        </FilterBar>
      </form>

      {result.rows.length === 0 ? (
        <EmptyState
          icon="email"
          title={
            filterEntries.length > 0
              ? translate("empty")
              : translate("emptyFirst")
          }
          description=""
          compact
          action={
            filterEntries.length > 0 ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/email-log">
                  <RotateCcw aria-hidden="true" className="size-4" />
                  {translate("filters.clear")}
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <TableFrame embedded>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{translate("columns.date")}</TableHead>
                <TableHead>{translate("columns.recipient")}</TableHead>
                <TableHead>{translate("columns.subject")}</TableHead>
                <TableHead className="hidden lg:table-cell">
                  {translate("columns.type")}
                </TableHead>
                <TableHead>{translate("columns.status")}</TableHead>
                <TableHead className="hidden md:table-cell">
                  {translate("columns.detail")}
                </TableHead>
                <TableHead className="hidden xl:table-cell">
                  {translate("columns.sentBy")}
                </TableHead>
                {canRetry ? (
                  <TableHead>{translate("columns.action")}</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((log) => (
                <EmailLogRow key={log.id} log={log} canRetry={canRetry} />
              ))}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      <Pagination
        page={page}
        pageSize={pageSize}
        totalCount={result.total}
        pageParam="emailLogPage"
        summary={translate("page", {
          page,
          totalPages,
          total: result.total,
        })}
      />
    </div>
  );
}

function EmailLogRow({
  log,
  canRetry,
}: {
  log: EmailLogEntry;
  canRetry: boolean;
}) {
  const translate = useTranslations("Admin.emailLog");
  const formatter = useFormatter();
  const [state, formAction, isPending] = useActionState<RetryState, FormData>(
    retryEmailSendAction,
    undefined,
  );
  // Refreshes the log table after a successful retry (no revalidatePath in
  // the action — see AGENTS.md).
  useActionFeedback(state);

  const typeLabel = EMAIL_LOG_TYPES.includes(log.type as EmailLogType)
    ? translate(`types.${log.type as EmailLogType}`)
    : log.type;
  const statusLabel =
    log.status === "SENT"
      ? translate("filters.sent")
      : translate("filters.failed");

  return (
    <TableRow>
      <TableCell className="text-xs whitespace-nowrap tabular-nums">
        {formatter.dateTime(log.sentAt, {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })}
      </TableCell>
      <TableCell
        className="max-w-48 truncate font-mono text-xs"
        title={log.sentTo}
      >
        {log.sentTo}
      </TableCell>
      <TableCell
        className="max-w-56 truncate text-sm"
        title={log.subject ?? ""}
      >
        {log.subject ?? "—"}
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        <Badge variant="outline">{typeLabel}</Badge>
      </TableCell>
      <TableCell>
        <Badge
          variant="secondary"
          className={
            log.status === "SENT"
              ? "bg-success/10 text-success-text"
              : "bg-destructive/10 text-destructive-text"
          }
        >
          {statusLabel}
        </Badge>
      </TableCell>
      <TableCell
        className="hidden max-w-56 truncate text-xs md:table-cell"
        title={log.errorMessage ?? ""}
      >
        {log.status === "FAILED"
          ? (log.errorMessage ?? translate("detail.sendFailed"))
          : translate("detail.accepted")}
      </TableCell>
      <TableCell className="hidden text-xs xl:table-cell">
        {log.sentByName === "System" ? translate("system") : log.sentByName}
      </TableCell>
      {canRetry ? (
        <TableCell>
          {isRetryable(log) ? (
            <form action={formAction}>
              <input type="hidden" name="logId" value={log.id} />
              <SubmitButton
                type="submit"
                size="sm"
                variant="outline"
                pending={isPending}
                disabled={isPending}
                icon={<RotateCcw aria-hidden="true" className="size-4" />}
              >
                {isPending ? translate("retrying") : translate("retry")}
              </SubmitButton>
            </form>
          ) : null}
        </TableCell>
      ) : null}
    </TableRow>
  );
}
