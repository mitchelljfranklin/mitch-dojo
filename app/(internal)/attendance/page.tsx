import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  ClipboardCheck,
  ExternalLink,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { DataTableShell, TableFrame } from "@/components/data-table-shell";
import { Pagination } from "@/components/pagination";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { parseIdParam, parsePageParam } from "@/lib/query-params";
import { isValidIsoDateString } from "@/lib/utils";
import {
  calendarDateUtcStart,
  localCalendarDateIso,
} from "@/lib/calendar-date";
import { listSessions } from "@/lib/db/sessions";
import { listAssignableLocations } from "@/lib/db/locations";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Attendance");
  return { title: translate("metaTitle") };
}

const PAGE_SIZE = 25;
// Default window: last 4 weeks + next 2 — today's classes on top of the
// list, recent history one click away. Time-travel beyond that via dates.
const DEFAULT_FROM_DAYS = -27;
const DEFAULT_TO_DAYS = 14;

type AttendancePageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

function isoDaysFromToday(days: number): string {
  return localCalendarDateIso(new Date(), days);
}

export default async function AttendancePage({
  searchParams,
}: AttendancePageProps) {
  const user = await requirePermission(PERMISSIONS.ATTENDANCE_VIEW);
  const canMark = hasPermission(user.permissions, PERMISSIONS.ATTENDANCE_MARK);
  const translate = await getTranslations("Attendance");
  const translateImport = await getTranslations("Attendance.import");
  const formatter = await getFormatter();

  const query = await searchParams;
  const fromParam = query.from?.trim() ?? "";
  const toParam = query.to?.trim() ?? "";
  const from = isValidIsoDateString(fromParam)
    ? fromParam
    : isoDaysFromToday(DEFAULT_FROM_DAYS);
  const to = isValidIsoDateString(toParam)
    ? toParam
    : isoDaysFromToday(DEFAULT_TO_DAYS);
  // The course filter matches the discipline select on the booking page in
  // spirit — here we list courses directly (they are few in a single dojo).
  const locations = await listAssignableLocations();
  const requestedLocationId = parseIdParam(query.location);
  const location =
    requestedLocationId &&
    locations.some((entry) => entry.id === requestedLocationId)
      ? requestedLocationId
      : "";
  const statusInput =
    query.status === "SCHEDULED" || query.status === "CANCELLED"
      ? query.status
      : "";
  const statusFilter = statusInput || undefined;
  const page = parsePageParam(query.page);

  const courseName = query.course?.trim() ?? "";
  const result = await listSessions({
    fromDate: calendarDateUtcStart(from),
    toDate: calendarDateUtcStart(to),
    courseNameContains: courseName || undefined,
    locationId: location || undefined,
    status: statusFilter,
    page,
    pageSize: PAGE_SIZE,
  });
  const hasFilters =
    (Boolean(fromParam) && isValidIsoDateString(fromParam)) ||
    (Boolean(toParam) && isValidIsoDateString(toParam)) ||
    Boolean(courseName) ||
    Boolean(location) ||
    Boolean(statusInput);
  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs segments={[{ label: translate("title") }]} />
      <PageHeader
        icon={ClipboardCheck}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          canMark ? (
            <Button asChild variant="outline">
              <Link href="/attendance/import">
                <Upload aria-hidden="true" className="size-4" />
                {translateImport("breadcrumb")}
              </Link>
            </Button>
          ) : null
        }
      />

      <form>
        <FilterBar>
          <FilterField
            label={translate("filters.from")}
            htmlFor="attendance-from"
          >
            <Input
              id="attendance-from"
              name="from"
              type="date"
              defaultValue={from}
              className="w-36"
            />
          </FilterField>
          <FilterField label={translate("filters.to")} htmlFor="attendance-to">
            <Input
              id="attendance-to"
              name="to"
              type="date"
              defaultValue={to}
              className="w-36"
            />
          </FilterField>
          <FilterField
            label={translate("filters.course")}
            htmlFor="attendance-course"
          >
            <Input
              id="attendance-course"
              name="course"
              placeholder={translate("filters.coursePlaceholder")}
              defaultValue={query.course ?? ""}
              className="w-44"
            />
          </FilterField>
          <FilterField
            label={translate("filters.location")}
            htmlFor="attendance-location"
          >
            <AutoSubmitSelect
              name="location"
              id="attendance-location"
              defaultValue={location || "ALL"}
              options={[
                { value: "ALL", label: translate("filters.allLocations") },
                ...locations.map((entry) => ({
                  value: entry.id,
                  label: entry.name,
                })),
              ]}
            />
          </FilterField>
          <FilterField
            label={translate("filters.status")}
            htmlFor="attendance-status"
          >
            <AutoSubmitSelect
              name="status"
              id="attendance-status"
              defaultValue={statusInput || "ALL"}
              options={[
                { value: "ALL", label: translate("filters.allStatuses") },
                {
                  value: "SCHEDULED",
                  label: translate("filters.scheduled"),
                },
                {
                  value: "CANCELLED",
                  label: translate("filters.cancelled"),
                },
              ]}
            />
          </FilterField>
          <Button type="submit" size="sm" variant="outline">
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            {translate("filters.filter")}
          </Button>
          {hasFilters ? (
            <Button asChild variant="ghost" size="sm">
              <Link href="/attendance">
                <RotateCcw aria-hidden="true" className="size-4" />
                {translate("filters.clear")}
              </Link>
            </Button>
          ) : null}
        </FilterBar>
      </form>

      <DataTableShell
        title={translate("sessionsTitle")}
        description={translate("sessionsDescription")}
        footer={
          result.sessions.length > 0 ? (
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              totalCount={result.totalCount}
            />
          ) : undefined
        }
      >
        {result.sessions.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon="sessions"
              title={translate("empty.title")}
              description={translate("empty.description")}
              compact
              action={
                hasFilters ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/attendance">
                      <RotateCcw aria-hidden="true" className="size-4" />
                      {translate("filters.clear")}
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <TableFrame embedded>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{translate("table.date")}</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    {translate("table.time")}
                  </TableHead>
                  <TableHead>{translate("table.course")}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {translate("table.location")}
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">
                    {translate("table.trainer")}
                  </TableHead>
                  <TableHead>{translate("table.status")}</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    {translate("table.marked")}
                  </TableHead>
                  <TableHead>
                    <span className="sr-only">
                      {translate("table.openSheet")}
                    </span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.sessions.map((session) => (
                  <TableRow key={session.id}>
                    <TableCell className="text-sm font-medium whitespace-nowrap tabular-nums">
                      {formatDay(session.date)}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden font-mono text-xs sm:table-cell">
                      {session.startTime}–{session.endTime}
                    </TableCell>
                    <TableCell className="text-sm" dir="auto">
                      {session.courseName}
                    </TableCell>
                    <TableCell className="hidden text-sm md:table-cell">
                      {session.locationName}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-sm lg:table-cell">
                      {session.trainerName ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={
                          session.status === "CANCELLED"
                            ? "bg-muted text-muted-foreground text-xs"
                            : "bg-info/10 text-info-text text-xs"
                        }
                      >
                        {session.status === "CANCELLED"
                          ? translate("status.cancelled")
                          : translate("status.scheduled")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs sm:table-cell">
                      {session.marked === 0
                        ? translate("table.notMarked")
                        : translate("table.markedSummary", {
                            marked: session.marked,
                            trained: session.trained,
                          })}
                    </TableCell>
                    <TableCell>
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/sessions/${session.id}`}>
                          <ExternalLink aria-hidden="true" className="size-4" />
                          {translate("table.openSheet")}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        )}
      </DataTableShell>
    </div>
  );
}
