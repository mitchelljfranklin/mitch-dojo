"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronDown, RotateCcw, SlidersHorizontal } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { InfoCallout } from "@/components/info-callout";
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
  EMAIL_LOG_TYPES,
  emailLogNonRetryableReason,
  isRetryableEmailLogEntry,
  isRetryableEmailLogStatus,
  type EmailLogEntry,
  type EmailLogType,
} from "@/lib/schemas/email-log";
import { clampPage, getTotalPages } from "@/lib/query-params";
import { cn } from "@/lib/utils";

// Single-use links and one-off confirmations that cannot be replayed — the
// UI hides their retry button (the server action refuses them too). Booking
// confirmations are one-per-booking: their tokens (chosen class/date) only
// exist in the prospect's free-text notes, so a retry would re-send with
// blank class details.
function isRetryable(log: EmailLogEntry): boolean {
  return isRetryableEmailLogEntry(log);
}

type EmailLogFormProps = {
  result: { rows: EmailLogEntry[]; total: number };
  counts: { all: number; failed: number; sent: number };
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
  counts,
  filters,
  page,
  pageSize,
  canRetry,
}: EmailLogFormProps) {
  const translate = useTranslations("Admin.emailLog");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const totalPages = getTotalPages(result.total, pageSize);
  const currentPage = clampPage(page, totalPages);
  const filterEntries = Object.entries(filters).filter(
    ([, value]) => value && value.length > 0,
  );
  const activeStatus =
    filters.emailStatus === "SENT" || filters.emailStatus === "FAILED"
      ? filters.emailStatus
      : "ALL";

  function statusTabHref(status: "ALL" | "SENT" | "FAILED"): string {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("emailLogPage");
    if (status === "ALL") params.delete("emailStatus");
    else params.set("emailStatus", status);
    const queryString = params.toString();
    return queryString ? `${pathname}?${queryString}` : pathname;
  }

  const tabs: {
    key: "ALL" | "SENT" | "FAILED";
    label: string;
    count: number;
  }[] = [
    { key: "ALL", label: translate("tabs.all"), count: counts.all },
    { key: "SENT", label: translate("filters.sent"), count: counts.sent },
    { key: "FAILED", label: translate("filters.failed"), count: counts.failed },
  ];

  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label={translate("tabs.aria")}
        className="border-border/60 flex flex-wrap items-center gap-1 border-b pb-2"
      >
        {tabs.map((tab) => {
          const isActive = tab.key === activeStatus;
          return (
            <Link
              key={tab.key}
              href={statusTabHref(tab.key)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "focus-visible:ring-ring/50 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-2",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {tab.label}
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs tabular-nums",
                  isActive
                    ? "bg-primary-foreground/20"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {tab.count}
              </span>
            </Link>
          );
        })}
      </nav>

      <InfoCallout tone="neutral" title={translate("retryPolicy.title")}>
        {translate("retryPolicy.body")}
      </InfoCallout>

      <form>
        {activeStatus !== "ALL" ? (
          <input type="hidden" name="emailStatus" value={activeStatus} />
        ) : null}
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
            label={translate("filters.type")}
            htmlFor="email-type"
            className="w-full sm:w-44"
          >
            <AutoSubmitSelect
              name="emailType"
              id="email-type"
              defaultValue={filters.emailType || ""}
              emptyOptionLabel={translate("filters.allTypes")}
              className="w-full"
              options={[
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
        page={currentPage}
        pageSize={pageSize}
        totalCount={result.total}
        pageParam="emailLogPage"
        summary={translate("page", {
          page: currentPage,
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
  const [expanded, setExpanded] = useState(false);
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
  const retryableStatus = isRetryableEmailLogStatus(log);
  const sendingInFlight = log.status === "SENDING" && !retryableStatus;
  const statusLabel =
    log.status === "SENT"
      ? translate("filters.sent")
      : sendingInFlight
        ? translate("filters.sending")
        : translate("filters.failed");
  const nonRetryableReason = retryableStatus
    ? emailLogNonRetryableReason(log.type)
    : null;
  const detailId = `email-log-detail-${log.id}`;
  const errorText =
    log.status === "SENT"
      ? translate("detail.accepted")
      : sendingInFlight
        ? translate("detail.sending")
        : (log.errorMessage ?? translate("detail.sendFailed"));

  return (
    <>
      <TableRow>
        <TableCell className="text-xs whitespace-nowrap tabular-nums">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
              aria-expanded={expanded}
              aria-controls={detailId}
              aria-label={
                expanded
                  ? translate("toggle.collapse", { recipient: log.sentTo })
                  : translate("toggle.expand", { recipient: log.sentTo })
              }
              onClick={() => setExpanded((value) => !value)}
            >
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "size-4 transition-transform",
                  expanded && "rotate-180",
                )}
              />
            </Button>
            <span>
              {formatter.dateTime(log.sentAt, {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </span>
          </div>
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
                : sendingInFlight
                  ? "bg-warning/10 text-warning-text"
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
          {errorText}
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
            ) : nonRetryableReason ? (
              <span className="text-muted-foreground block max-w-48 text-xs">
                {translate("notRetryable.prefix")} —{" "}
                {translate(`notRetryable.${nonRetryableReason}`)}
              </span>
            ) : null}
          </TableCell>
        ) : null}
      </TableRow>
      {expanded ? (
        <TableRow className="bg-muted/30 hover:bg-muted/30">
          <TableCell id={detailId} colSpan={canRetry ? 8 : 7}>
            <dl className="grid gap-3 p-1 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("entry.recipient")}
                </dt>
                <dd className="mt-0.5 font-mono text-xs break-all" dir="auto">
                  {log.sentTo}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("entry.type")}
                </dt>
                <dd className="mt-0.5">{typeLabel}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("entry.sentBy")}
                </dt>
                <dd className="mt-0.5" dir="auto">
                  {log.sentByName === "System"
                    ? translate("system")
                    : log.sentByName}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("entry.sentAt")}
                </dt>
                <dd className="mt-0.5 tabular-nums">
                  {formatter.dateTime(log.sentAt, {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("entry.subject")}
                </dt>
                <dd className="mt-0.5 break-words" dir="auto">
                  {log.subject ?? translate("entry.none")}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("entry.dedupKey")}
                </dt>
                <dd className="mt-0.5 font-mono text-xs break-all" dir="auto">
                  {log.dedupKey ?? translate("entry.none")}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("entry.error")}
                </dt>
                <dd
                  className="mt-0.5 break-words whitespace-pre-wrap"
                  dir="auto"
                >
                  {errorText}
                </dd>
              </div>
              {nonRetryableReason ? (
                <div className="sm:col-span-2">
                  <p className="text-muted-foreground text-xs">
                    {translate("notRetryable.prefix")} —{" "}
                    {translate(`notRetryable.${nonRetryableReason}`)}
                  </p>
                </div>
              ) : null}
            </dl>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}
