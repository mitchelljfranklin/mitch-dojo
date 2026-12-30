import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  CalendarClock,
  ClipboardCheck,
  Download,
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
import { InfoCallout } from "@/components/info-callout";
import { PageHeader } from "@/components/page-header";
import { ProgressBar } from "@/components/progress-bar";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { DataTableShell, TableFrame } from "@/components/data-table-shell";
import { Pagination } from "@/components/pagination";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  buildPageHref,
  firstQueryParam,
  getTotalPages,
  normalizeSearchParams,
  parseIdParam,
  parsePageParam,
} from "@/lib/query-params";
import { isValidIsoDateString } from "@/lib/utils";
import {
  calendarDateUtcStart,
  localCalendarDateIso,
  utcCalendarDateIso,
} from "@/lib/calendar-date";
import {
  ATTENDANCE_PRESETS,
  getAttendancePresetRange,
  parseAttendancePreset,
} from "@/lib/attendance-presets";
import { ensureUpcomingSessions, listSessions } from "@/lib/db/sessions";
import { listAssignableLocations } from "@/lib/db/locations";
import { getCourse } from "@/lib/db/courses";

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
const NEEDS_MARKING_LOOKBACK_DAYS = -29;

type AttendancePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function isoDaysFromToday(days: number): string {
  return localCalendarDateIso(new Date(), days);
}

export default async function AttendancePage({
  searchParams,
}: AttendancePageProps) {
  const user = await requirePermission(PERMISSIONS.ATTENDANCE_VIEW);
  const canMark = hasPermission(user.permissions, PERMISSIONS.ATTENDANCE_MARK);
  const canManageBreaks = hasPermission(
    user.permissions,
    PERMISSIONS.LOCATIONS_EDIT,
  );
  const translate = await getTranslations("Attendance");
  const translateImport = await getTranslations("Attendance.import");
  const formatter = await getFormatter();

  await ensureUpcomingSessions();

  const query = normalizeSearchParams(await searchParams);
  const presetKey = parseAttendancePreset(firstQueryParam(query.preset));
  const presetRange = presetKey
    ? getAttendancePresetRange(presetKey)
    : undefined;
  const needsMarking = firstQueryParam(query.needsMarking) === "1";
  const fromParam = firstQueryParam(query.from).trim();
  const toParam = firstQueryParam(query.to).trim();
  const from =
    !presetRange && isValidIsoDateString(fromParam)
      ? fromParam
      : (presetRange?.from ??
        (needsMarking
          ? isoDaysFromToday(NEEDS_MARKING_LOOKBACK_DAYS)
          : isoDaysFromToday(DEFAULT_FROM_DAYS)));
  const to =
    !presetRange && isValidIsoDateString(toParam)
      ? toParam
      : (presetRange?.to ??
        (needsMarking
          ? isoDaysFromToday(0)
          : isoDaysFromToday(DEFAULT_TO_DAYS)));
  const locations = await listAssignableLocations();
  const requestedLocationId = parseIdParam(query.location);
  const location =
    requestedLocationId &&
    locations.some((entry) => entry.id === requestedLocationId)
      ? requestedLocationId
      : "";
  const rawStatus = firstQueryParam(query.status);
  const statusInput =
    rawStatus === "SCHEDULED" || rawStatus === "CANCELLED" ? rawStatus : "";
  const statusFilter = statusInput || undefined;
  const page = parsePageParam(query.page);
  const requestedCourseId = parseIdParam(query.courseId);
  const scopedCourse = requestedCourseId
    ? await getCourse(requestedCourseId)
    : null;
  const courseName = firstQueryParam(query.course).trim();
  const courseId = courseName ? undefined : (scopedCourse?.id ?? undefined);

  const todayIso = isoDaysFromToday(0);
  const [result, needsMarkingCountResult] = await Promise.all([
    listSessions({
      fromDate: calendarDateUtcStart(from),
      toDate: calendarDateUtcStart(to),
      courseId,
      courseNameContains: courseName || undefined,
      locationId: location || undefined,
      status: statusFilter,
      needsMarking,
      page,
      pageSize: PAGE_SIZE,
    }),
    listSessions({
      fromDate: calendarDateUtcStart(
        isoDaysFromToday(NEEDS_MARKING_LOOKBACK_DAYS),
      ),
      toDate: calendarDateUtcStart(todayIso),
      courseId,
      courseNameContains: courseName || undefined,
      locationId: location || undefined,
      status: statusFilter,
      needsMarking: true,
      page: 1,
      pageSize: 1,
    }),
  ]);
  const totalPages = getTotalPages(result.totalCount, PAGE_SIZE);
  if (page > totalPages) {
    redirect(buildPageHref("/attendance", query, totalPages));
  }
  const needsMarkingCount = needsMarkingCountResult.totalCount;
  const hasFilters =
    (Boolean(fromParam) && isValidIsoDateString(fromParam)) ||
    (Boolean(toParam) && isValidIsoDateString(toParam)) ||
    Boolean(presetKey) ||
    Boolean(courseName) ||
    Boolean(courseId) ||
    Boolean(location) ||
    Boolean(statusInput) ||
    needsMarking;
  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const formatTime = (value: string) => {
    const [hours, minutes] = value.split(":").map(Number);
    return formatter.dateTime(
      new Date(Date.UTC(2000, 0, 1, hours ?? 0, minutes ?? 0)),
      { hour: "numeric", minute: "2-digit", timeZone: "UTC" },
    );
  };

  const baseFilterParams = () => {
    const params = new URLSearchParams();
    if (location) params.set("location", location);
    if (courseName) params.set("course", courseName);
    if (courseId) params.set("courseId", courseId);
    if (statusInput) params.set("status", statusInput);
    return params;
  };
  const clearCourseScopeHref = () => {
    const params = baseFilterParams();
    params.delete("courseId");
    params.delete("course");
    if (presetKey) params.set("preset", presetKey);
    if (needsMarking) params.set("needsMarking", "1");
    const search = params.toString();
    return search ? `/attendance?${search}` : "/attendance";
  };
  const presetHref = (key: string) => {
    const params = baseFilterParams();
    params.set("preset", key);
    if (needsMarking) params.set("needsMarking", "1");
    return `/attendance?${params.toString()}`;
  };
  const needsMarkingHref = () => {
    const params = baseFilterParams();
    if (needsMarking) {
      if (presetKey) params.set("preset", presetKey);
      else {
        if (fromParam && isValidIsoDateString(fromParam)) {
          params.set("from", fromParam);
        }
        if (toParam && isValidIsoDateString(toParam)) {
          params.set("to", toParam);
        }
      }
    } else {
      params.set("needsMarking", "1");
    }
    return params.toString()
      ? `/attendance?${params.toString()}`
      : "/attendance";
  };

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs segments={[{ label: translate("title") }]} />
      <PageHeader
        icon={ClipboardCheck}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            <Button asChild variant="outline">
              <a href="/api/attendance/export" download>
                <Download aria-hidden="true" className="size-4" />
                {translate("exportCsv")}
              </a>
            </Button>
            {canMark ? (
              <Button asChild variant="outline">
                <Link href="/attendance/import">
                  <Upload aria-hidden="true" className="size-4" />
                  {translateImport("breadcrumb")}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {needsMarkingCount > 0 && !needsMarking ? (
        <InfoCallout tone="warning" icon={<CalendarClock className="size-4" />}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {translate("needsMarking.banner", {
                count: needsMarkingCount,
              })}
            </span>
            <Button asChild size="sm" variant="outline">
              <Link href={needsMarkingHref()}>
                <ClipboardCheck aria-hidden="true" className="size-4" />
                {translate("needsMarking.show")}
              </Link>
            </Button>
          </div>
        </InfoCallout>
      ) : null}
      {needsMarking ? (
        <InfoCallout tone="info" icon={<CalendarClock className="size-4" />}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{translate("needsMarking.active")}</span>
            <Button asChild size="sm" variant="outline">
              <Link href={needsMarkingHref()}>
                <RotateCcw aria-hidden="true" className="size-4" />
                {translate("needsMarking.clear")}
              </Link>
            </Button>
          </div>
        </InfoCallout>
      ) : null}

      <form className="flex flex-col gap-3">
        {courseId ? (
          <input type="hidden" name="courseId" value={courseId} />
        ) : null}
        {needsMarking ? (
          <input type="hidden" name="needsMarking" value="1" />
        ) : null}
        {courseId && scopedCourse ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="bg-info/10 text-info-text text-xs"
            >
              {translate("filters.courseScope", {
                course: scopedCourse.name,
              })}
            </Badge>
            <Button asChild size="sm" variant="ghost">
              <Link href={clearCourseScopeHref()}>
                <RotateCcw aria-hidden="true" className="size-3.5" />
                {translate("filters.clearCourseScope")}
              </Link>
            </Button>
          </div>
        ) : null}
        <FilterBar>
          <FilterField
            label={translate("filters.presets")}
            className="shrink-0"
          >
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label={translate("filters.presetsAria")}
            >
              {ATTENDANCE_PRESETS.map((key) => (
                <Button
                  key={key}
                  asChild
                  size="sm"
                  variant={key === presetKey ? "default" : "outline"}
                >
                  <Link
                    href={presetHref(key)}
                    aria-current={key === presetKey ? "page" : undefined}
                  >
                    {translate(`presets.${key}`)}
                  </Link>
                </Button>
              ))}
            </div>
          </FilterField>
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
              placeholder={
                courseId && scopedCourse
                  ? translate("filters.courseOverridePlaceholder")
                  : translate("filters.coursePlaceholder")
              }
              defaultValue={courseName}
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
              defaultValue={location || ""}
              emptyOptionLabel={translate("filters.allLocations")}
              options={[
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
              defaultValue={statusInput || ""}
              emptyOptionLabel={translate("filters.allStatuses")}
              options={[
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
                {result.sessions.map((session) => {
                  const isCancelled = session.status === "CANCELLED";
                  const progressPercent =
                    session.eligible > 0
                      ? Math.min(
                          100,
                          Math.round((session.marked / session.eligible) * 100),
                        )
                      : session.marked > 0
                        ? 100
                        : 0;
                  const isToday = utcCalendarDateIso(session.date) === todayIso;
                  return (
                    <TableRow key={session.id}>
                      <TableCell className="text-sm font-medium whitespace-nowrap tabular-nums">
                        {formatDay(session.date)}
                        {isToday ? (
                          <Badge
                            variant="secondary"
                            className="bg-primary/10 text-primary-text ms-2 text-xs"
                          >
                            {translate("table.today")}
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-muted-foreground hidden font-mono text-xs sm:table-cell">
                        {formatTime(session.startTime)}–
                        {formatTime(session.endTime)}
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
                        <div className="flex flex-col gap-1">
                          <Badge
                            variant="secondary"
                            className={
                              isCancelled
                                ? "bg-muted text-muted-foreground w-fit text-xs"
                                : "bg-info/10 text-info-text w-fit text-xs"
                            }
                          >
                            {isCancelled
                              ? translate("status.cancelled")
                              : translate("status.scheduled")}
                          </Badge>
                          {isCancelled ? (
                            <span
                              className="text-muted-foreground text-xs"
                              dir="auto"
                            >
                              {session.cancelledByBreakName
                                ? translate("table.cancelledByBreak", {
                                    name: session.cancelledByBreakName,
                                  })
                                : translate("table.cancelledManually")}
                            </span>
                          ) : null}
                          {isCancelled &&
                          session.cancelledByBreakId &&
                          canManageBreaks ? (
                            <Link
                              href="/admin/breaks"
                              className="text-primary-text text-xs hover:underline"
                            >
                              {translate("table.viewBreak")}
                            </Link>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="hidden text-xs sm:table-cell">
                        {isCancelled ? (
                          <span className="text-muted-foreground">
                            {translate("table.notApplicable")}
                          </span>
                        ) : (
                          <div className="flex min-w-32 flex-col gap-1">
                            <ProgressBar
                              value={progressPercent}
                              tone={
                                session.marked === 0
                                  ? "info"
                                  : session.marked >= session.eligible &&
                                      session.eligible > 0
                                    ? "success"
                                    : "accent"
                              }
                              label={translate("table.progressAria", {
                                marked: session.marked,
                                eligible: session.eligible,
                              })}
                            />
                            <span className="text-muted-foreground text-xs tabular-nums">
                              {translate("table.progressSummary", {
                                marked: session.marked,
                                eligible: session.eligible,
                                trained: session.trained,
                              })}
                            </span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {isCancelled ? (
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/sessions/${session.id}`}>
                              <ExternalLink
                                aria-hidden="true"
                                className="size-4"
                              />
                              {translate("table.openSheet")}
                            </Link>
                          </Button>
                        ) : canMark ? (
                          <Button
                            asChild
                            variant={
                              session.marked === 0 ? "default" : "outline"
                            }
                            size="sm"
                          >
                            <Link href={`/sessions/${session.id}`}>
                              <ClipboardCheck
                                aria-hidden="true"
                                className="size-4"
                              />
                              {translate("table.markAttendance")}
                            </Link>
                          </Button>
                        ) : (
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/sessions/${session.id}`}>
                              <ExternalLink
                                aria-hidden="true"
                                className="size-4"
                              />
                              {translate("table.openSheet")}
                            </Link>
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableFrame>
        )}
      </DataTableShell>
    </div>
  );
}
