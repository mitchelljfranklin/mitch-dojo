import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  BarChart3,
  Download,
  Gauge,
  Mail,
  Phone,
  Receipt,
  Target,
  UserRound,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScoreStatCard, StatCard } from "@/components/stat-card";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { SectionCard } from "@/components/section-card";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { InfoCallout } from "@/components/info-callout";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { AttendanceChart } from "@/components/analytics-attendance-chart";
import { RevenueChart } from "@/components/analytics-revenue-chart";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { normalizeSearchParams, parseIdParam } from "@/lib/query-params";
import {
  ANALYTICS_RANGE_KEYS,
  getAnalyticsRange,
  parseAnalyticsRange,
  previousAnalyticsPeriodNow,
} from "@/lib/analytics-range";
import {
  getAnalyticsOverview,
  getAttendanceTrend,
  getAtRiskStudents,
  getMembersPerLocation,
  getRevenueTrend,
} from "@/lib/db/analytics";
import { getAttendanceRates } from "@/lib/db/reports";
import { listAssignableLocations } from "@/lib/db/locations";
import { getMembershipsSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Analytics");
  return { title: translate("metaTitle") };
}

const AT_RISK_WINDOW_DAYS = 14;
const AT_RISK_VISIBLE_ROWS = 10;

type AnalyticsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function AnalyticsPage({
  searchParams,
}: AnalyticsPageProps) {
  const user = await requirePermission(PERMISSIONS.ANALYTICS_VIEW);
  const canViewStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );

  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Analytics");
  const formatter = await getFormatter();
  const locations = await listAssignableLocations();
  const requestedLocationId = parseIdParam(query.location);
  const locationId =
    requestedLocationId &&
    locations.some((location) => location.id === requestedLocationId)
      ? requestedLocationId
      : undefined;
  const rangeKey = parseAnalyticsRange(query.range);
  const range = getAnalyticsRange(rangeKey);
  const rangeLabel = translate(`ranges.${rangeKey}`);
  const now = new Date();

  // Previous window ends the day before the current window starts, built from
  // local calendar components at noon so DST and timezone offsets cannot
  // overlap or skip a boundary day.
  const previousPeriodNow = previousAnalyticsPeriodNow(now, range.days);
  const [
    overview,
    attendanceTrend,
    revenueTrend,
    atRiskRows,
    perLocation,
    attendanceRates,
    previousAttendanceRates,
    { currency },
  ] = await Promise.all([
    getAnalyticsOverview(now, locationId, range.days),
    getAttendanceTrend(range.attendanceWeeks, locationId, now),
    getRevenueTrend(range.revenueMonths, locationId, now),
    getAtRiskStudents(AT_RISK_WINDOW_DAYS, 1000, now, locationId),
    getMembersPerLocation(locationId),
    getAttendanceRates(range.days, locationId, now),
    getAttendanceRates(range.days, locationId, previousPeriodNow),
    getMembershipsSettings(),
  ]);

  const atRisk = atRiskRows.slice(0, AT_RISK_VISIBLE_ROWS);
  const atRiskCount = atRiskRows.length;
  const oldestLapseDays = atRiskRows.reduce(
    (oldest, row) => Math.max(oldest, row.daysSince),
    0,
  );
  const ratedStudentCount = attendanceRates.rows.filter(
    (row) => row.ratePercent !== null,
  ).length;

  const attendanceData = attendanceTrend.map((bucket) => ({
    label: formatter.dateTime(new Date(`${bucket.weekStart}T00:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }),
    attendances: bucket.attendances,
    uniqueAttendees: bucket.uniqueAttendees,
  }));
  const revenueData = revenueTrend.map((bucket) => ({
    label: formatter.dateTime(new Date(`${bucket.month}-01T00:00:00Z`), {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }),
    collected: bucket.collectedCents,
    currency,
  }));
  const formatDate = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const formatMoney = (cents: number) =>
    formatter.number(cents / 100, { style: "currency", currency });
  const formatUpdatedTime = (value: Date) =>
    formatter.dateTime(value, {
      hour: "2-digit",
      minute: "2-digit",
    });
  const trendFor = (delta: number): "up" | "down" | "stable" =>
    delta > 0 ? "up" : delta < 0 ? "down" : "stable";
  const formatDeltaNote = (
    delta: number,
    kind: "count" | "points" | "money",
  ): string => {
    const prefix =
      kind === "points"
        ? "deltaPoints"
        : kind === "money"
          ? "deltaMoney"
          : "delta";
    if (delta === 0) {
      return translate("statsNotes.deltaSame", { range: rangeLabel });
    }
    const value =
      kind === "money" ? formatMoney(Math.abs(delta)) : String(Math.abs(delta));
    return translate(
      delta > 0 ? `statsNotes.${prefix}Up` : `statsNotes.${prefix}Down`,
      { delta: value, range: rangeLabel },
    );
  };
  const activeJoinDelta =
    overview.newActiveInRange - overview.newActiveInPreviousRange;
  const trialsDelta =
    overview.newOpenTrialsInRange - overview.newOpenTrialsInPreviousRange;
  const revenueDelta =
    overview.collectedInRangeCents - overview.collectedInPreviousRangeCents;
  const attendanceDelta =
    attendanceRates.averageRatePercent !== null &&
    previousAttendanceRates.averageRatePercent !== null
      ? attendanceRates.averageRatePercent -
        previousAttendanceRates.averageRatePercent
      : null;

  const scopeQuery = new URLSearchParams();
  scopeQuery.set("range", rangeKey);
  if (locationId) scopeQuery.set("location", locationId);
  const exportHref = `/api/analytics/export?${scopeQuery.toString()}`;
  const rangeHref = (key: string) => {
    const params = new URLSearchParams();
    params.set("range", key);
    if (locationId) params.set("location", locationId);
    return `/analytics?${params.toString()}`;
  };
  const scopeLabel = locationId
    ? (locations.find((location) => location.id === locationId)?.name ?? "")
    : translate("filters.allLocations");

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs segments={[{ label: translate("title") }]} />
      <PageHeader
        icon={BarChart3}
        title={translate("title")}
        description={translate("subtitle")}
        meta={
          <span className="text-muted-foreground text-xs">
            {translate("scopeLine", {
              location: scopeLabel,
              range: rangeLabel,
              time: formatUpdatedTime(now),
            })}
          </span>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <a href={exportHref} download>
                <Download aria-hidden="true" className="size-4" />
                {translate("actions.export")}
              </a>
            </Button>
            <PrintButton />
          </>
        }
      />

      <div className="bg-background/95 sticky top-[var(--app-header-height)] z-10 rounded-xl print:hidden">
        <form>
          <input type="hidden" name="range" value={rangeKey} />
          <FilterBar>
            <FilterField
              label={translate("filters.range")}
              className="shrink-0"
            >
              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label={translate("filters.rangeAria")}
              >
                {ANALYTICS_RANGE_KEYS.map((key) => (
                  <Button
                    key={key}
                    asChild
                    size="sm"
                    variant={key === rangeKey ? "default" : "outline"}
                  >
                    <Link
                      href={rangeHref(key)}
                      aria-current={key === rangeKey ? "page" : undefined}
                    >
                      {translate(`presetLabels.${key}`)}
                    </Link>
                  </Button>
                ))}
              </div>
            </FilterField>
            <FilterField
              label={translate("locations.location")}
              htmlFor="analytics-location"
            >
              <AutoSubmitSelect
                name="location"
                id="analytics-location"
                defaultValue={locationId ?? ""}
                emptyOptionLabel={translate("filters.allLocations")}
                className="w-56"
                ariaLabel={translate("filters.locationAria")}
                options={[
                  ...locations.map((location) => ({
                    value: location.id,
                    label: location.name,
                  })),
                ]}
              />
            </FilterField>
          </FilterBar>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={translate("stats.activeStudents")}
          value={overview.activeStudents}
          tone="accent"
          icon={<Users aria-hidden="true" className="size-4" />}
          href={canViewStudents ? "/students?status=ACTIVE" : undefined}
          trend={trendFor(activeJoinDelta)}
          note={`${translate("statsNotes.joinedInRange", {
            count: overview.newActiveInRange,
            range: rangeLabel,
          })} · ${formatDeltaNote(activeJoinDelta, "count")}`}
        />
        <StatCard
          label={translate("stats.trialsNeedingFollowUp")}
          value={overview.openTrialsNeedingFollowUp}
          tone="info"
          icon={<Target aria-hidden="true" className="size-4" />}
          href={canViewStudents ? "/trials" : undefined}
          trend={trendFor(trialsDelta)}
          note={`${translate("statsNotes.trialsOpenedInRange", {
            count: overview.newOpenTrialsInRange,
            range: rangeLabel,
          })} · ${formatDeltaNote(trialsDelta, "count")}`}
        />
        <StatCard
          label={translate("stats.collectedInRange")}
          value={overview.collectedInRangeCents / 100}
          formattedValue={formatMoney(overview.collectedInRangeCents)}
          tone="success"
          icon={<Receipt aria-hidden="true" className="size-4" />}
          href="/reports?tab=revenue"
          trend={trendFor(revenueDelta)}
          note={`${translate("statsNotes.paymentsInRange", {
            count: overview.paymentsInRange,
            range: rangeLabel,
          })} · ${formatDeltaNote(revenueDelta, "money")}`}
        />
        <ScoreStatCard
          label={translate("stats.attendanceRate")}
          score={
            attendanceRates.averageRatePercent !== null
              ? attendanceRates.averageRatePercent / 100
              : null
          }
          tone="accent"
          icon={<Gauge aria-hidden="true" className="size-4" />}
          trend={
            attendanceDelta !== null ? trendFor(attendanceDelta) : undefined
          }
          note={`${translate("statsNotes.ratedStudents", {
            count: ratedStudentCount,
          })}${
            attendanceDelta !== null
              ? ` · ${formatDeltaNote(attendanceDelta, "points")}`
              : ""
          }`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <AttendanceChart
          data={attendanceData}
          title={translate("charts.attendanceTitleRange", {
            range: rangeLabel,
          })}
          description={translate("charts.attendanceDescription")}
        />
        <div className="flex flex-col gap-2">
          {locationId ? (
            <p className="text-muted-foreground text-xs">
              {translate("filters.locationHint")}
            </p>
          ) : null}
          <RevenueChart
            data={revenueData}
            title={translate("charts.revenueTitleRange", { range: rangeLabel })}
            description={translate("charts.revenueDescription")}
          />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title={translate("retention.title")}
          description={translate("retention.description")}
        >
          <div className="flex flex-col gap-3">
            {overview.activeStudents > 0 && atRiskCount > 0 ? (
              <InfoCallout tone="warning">
                {translate("insight.atRisk", {
                  count: atRiskCount,
                  days: AT_RISK_WINDOW_DAYS,
                  oldest: oldestLapseDays,
                })}
              </InfoCallout>
            ) : null}
            {overview.activeStudents > 0 && atRiskCount === 0 ? (
              <InfoCallout tone="info">
                {translate("insight.healthy", {
                  days: AT_RISK_WINDOW_DAYS,
                })}
              </InfoCallout>
            ) : null}
            {atRisk.length === 0 ? (
              <EmptyState
                icon="students"
                title={translate("retention.empty")}
                description=""
                compact
              />
            ) : (
              <div className="flex flex-col gap-2">
                {atRisk.map((row) => {
                  const phone = canViewStudents
                    ? row.phone?.trim() || row.guardianPhone?.trim()
                    : "";
                  const email = canViewStudents
                    ? row.email?.trim() || row.guardianEmail?.trim()
                    : "";
                  return (
                    <div
                      key={row.studentId}
                      className="border-border/60 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                    >
                      <div className="min-w-0">
                        {canViewStudents ? (
                          <Link
                            href={`/students/${row.studentId}`}
                            className="font-medium hover:underline"
                            dir="auto"
                          >
                            {row.name}
                          </Link>
                        ) : (
                          <span className="font-medium" dir="auto">
                            {row.name}
                          </span>
                        )}
                        <div className="text-muted-foreground text-xs">
                          {row.lastAttendedAt
                            ? translate("retention.lastSeen", {
                                date: formatDate(row.lastAttendedAt),
                              })
                            : translate("retention.joined", {
                                days: row.daysSince,
                              })}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="secondary"
                          className="bg-warning/10 text-warning-text"
                        >
                          {translate("retention.days", {
                            count: row.daysSince,
                          })}
                        </Badge>
                        {canViewStudents ? (
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/students/${row.studentId}`}>
                              <UserRound
                                aria-hidden="true"
                                className="size-4"
                              />
                              {translate("retention.openStudent")}
                            </Link>
                          </Button>
                        ) : null}
                        {phone ? (
                          <Button asChild size="sm" variant="outline">
                            <a href={`tel:${phone}`}>
                              <Phone aria-hidden="true" className="size-4" />
                              {translate("retention.call")}
                            </a>
                          </Button>
                        ) : null}
                        {email ? (
                          <Button asChild size="sm" variant="outline">
                            <a href={`mailto:${email}`}>
                              <Mail aria-hidden="true" className="size-4" />
                              {translate("retention.email")}
                            </a>
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard
          flush
          title={translate("locations.title")}
          description={translate("locations.description")}
        >
          <TableFrame embedded>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{translate("locations.location")}</TableHead>
                  <TableHead className="text-end">
                    {translate("locations.members")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {perLocation.map((row) => (
                  <TableRow key={row.locationId}>
                    <TableCell>{row.locationName}</TableCell>
                    <TableCell className="text-end tabular-nums">
                      {row.members}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        </SectionCard>
      </div>
    </div>
  );
}
