import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  Download,
  FileBarChart,
  Gauge,
  Receipt,
  Repeat,
  Wallet,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { SectionCard } from "@/components/section-card";
import { SendBirthdayWishButton } from "@/components/send-birthday-wish-button";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { StackedProgressBar } from "@/components/progress-bar";
import { ScoreStatCard, StatCard } from "@/components/stat-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { normalizeSearchParams, parseIdParam } from "@/lib/query-params";
import {
  REPORT_DAY_WINDOWS,
  REPORT_MONTH_WINDOWS,
  parseReportDays,
  parseReportMonths,
  parseReportTab,
} from "@/lib/report-filters";
import { listAssignableLocations } from "@/lib/db/locations";
import {
  getCommunicationsSettings,
  getMembershipsSettings,
} from "@/lib/settings";
import { ScoreThresholds } from "@/lib/utils";
import {
  getAttendanceRates,
  getCelebrations,
  getRevenueReport,
} from "@/lib/db/reports";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Reports");
  return { title: translate("metaTitle") };
}

type ReportsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function ReportsPage({ searchParams }: ReportsPageProps) {
  const user = await requirePermission(PERMISSIONS.ANALYTICS_VIEW);
  const canSendWishes = hasPermission(
    user.permissions,
    PERMISSIONS.COMMUNICATIONS_EDIT,
  );
  const canViewStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Reports");
  const translateMemberships = await getTranslations("Memberships");
  const formatter = await getFormatter();

  const tab = parseReportTab(query.tab);
  const days = parseReportDays(query.days);
  const months = parseReportMonths(query.months);
  const locations = await listAssignableLocations();
  const requestedLocationId = parseIdParam(query.location);
  const locationId =
    requestedLocationId &&
    locations.some((location) => location.id === requestedLocationId)
      ? requestedLocationId
      : undefined;
  const now = new Date();

  const [attendance, celebrations, revenue, memberships, communications] =
    await Promise.all([
      getAttendanceRates(days, locationId, now),
      getCelebrations(now, locationId),
      getRevenueReport(months, now, locationId),
      getMembershipsSettings(),
      getCommunicationsSettings(),
    ]);
  const currency = memberships.currency;
  const formatMoney = (cents: number) =>
    formatter.number(cents / 100, { style: "currency", currency });
  const formatPercent = (ratio: number) =>
    formatter.number(ratio, { style: "percent", maximumFractionDigits: 0 });
  const formatUpdatedTime = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  const attendanceBands = { high: 0, medium: 0, low: 0 };
  for (const row of attendance.rows) {
    if (row.ratePercent === null) continue;
    const score = row.ratePercent / 100;
    if (score >= ScoreThresholds.green) attendanceBands.high += 1;
    else if (score >= ScoreThresholds.amber) attendanceBands.medium += 1;
    else attendanceBands.low += 1;
  }
  const ratedCount =
    attendanceBands.high + attendanceBands.medium + attendanceBands.low;
  const revenuePayments = revenue.byPlan.reduce(
    (sum, row) => sum + row.payments,
    0,
  );
  const celebrationCount =
    celebrations.birthdays.length + celebrations.anniversaries.length;

  const windowLabel =
    tab === "attendance"
      ? translate("windows.lastDays", { days })
      : tab === "revenue"
        ? translate("windows.lastMonths", { months })
        : translate("windows.currentMonth", {
            month: formatter.dateTime(now, {
              month: "long",
              year: "numeric",
            }),
          });
  const locationLabel = locationId
    ? (locations.find((location) => location.id === locationId)?.name ?? "")
    : translate("filters.allLocations");
  const todayDay = now.getDate();

  const buildHref = (changes: {
    tab?: "attendance" | "revenue" | "celebrations";
    days?: number;
    months?: number;
    location?: string | null;
  }) => {
    const params = new URLSearchParams();
    params.set("tab", changes.tab ?? tab);
    const nextDays = changes.days ?? days;
    const nextMonths = changes.months ?? months;
    if (nextDays !== 30) params.set("days", String(nextDays));
    if (nextMonths !== 6) params.set("months", String(nextMonths));
    const nextLocation =
      changes.location === null ? undefined : (changes.location ?? locationId);
    if (nextLocation) params.set("location", nextLocation);
    return `/reports?${params.toString()}`;
  };
  const scopeQuery = (extra: URLSearchParams) => {
    if (locationId) extra.set("location", locationId);
    return `?${extra.toString()}`;
  };
  const exportHref =
    tab === "revenue"
      ? `/api/reports/revenue${scopeQuery(new URLSearchParams({ months: String(months) }))}`
      : tab === "celebrations"
        ? `/api/reports/celebrations${scopeQuery(new URLSearchParams({ variant: "birthdays" }))}`
        : `/api/reports/attendance-rates${scopeQuery(new URLSearchParams({ days: String(days) }))}`;

  const tabs = [
    {
      key: "attendance" as const,
      label: translate("tabs.attendance"),
      count: attendance.rows.length,
    },
    {
      key: "revenue" as const,
      label: translate("tabs.revenue"),
      count: revenuePayments,
    },
    {
      key: "celebrations" as const,
      label: translate("tabs.celebrations"),
      count: celebrationCount,
    },
  ];

  const renderCelebrationRows = (
    rows: typeof celebrations.birthdays,
    kind: "birthdays" | "anniversaries",
  ) => (
    <ul className="flex flex-col gap-3 text-sm">
      {rows.map((row) => {
        const hasRecipient = Boolean(
          row.studentEmail?.trim() || row.guardianEmail?.trim(),
        );
        const isBirthdayToday = kind === "birthdays" && row.day === todayDay;
        return (
          <li
            key={row.studentId}
            className="border-border/60 flex flex-wrap items-start justify-between gap-3 rounded-lg border p-3"
          >
            <div className="min-w-0">
              {canViewStudents ? (
                <UiLink href={`/students/${row.studentId}`} dir="auto">
                  {row.name}
                </UiLink>
              ) : (
                <span dir="auto">{row.name}</span>
              )}
              <div className="text-muted-foreground text-xs">
                {kind === "birthdays"
                  ? translate("birthdays.day", {
                      day: row.day,
                      years: row.years,
                    })
                  : translate("anniversaries.day", {
                      day: row.day,
                      years: row.years,
                    })}
              </div>
              {row.locationNames.length > 0 ? (
                <div className="text-muted-foreground text-xs" dir="auto">
                  {row.locationNames.join(" · ")}
                </div>
              ) : null}
              {canViewStudents &&
              (row.guardianName || row.guardianEmail || row.guardianPhone) ? (
                <div
                  className="text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs"
                  dir="auto"
                >
                  {row.guardianName ? <span>{row.guardianName}</span> : null}
                  {row.guardianEmail ? (
                    <a
                      href={`mailto:${row.guardianEmail}`}
                      className="hover:underline"
                    >
                      {row.guardianEmail}
                    </a>
                  ) : null}
                  {row.guardianPhone ? (
                    <a
                      href={`tel:${row.guardianPhone}`}
                      className="hover:underline"
                    >
                      {row.guardianPhone}
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
            {kind === "birthdays" && isBirthdayToday ? (
              <div className="print:hidden">
                {row.wishSent ? (
                  <Badge
                    variant="secondary"
                    className="bg-success/10 text-success-text"
                  >
                    {translate("wishes.sentBadge")}
                  </Badge>
                ) : canSendWishes &&
                  communications.birthdayEmailsEnabled &&
                  hasRecipient ? (
                  <SendBirthdayWishButton
                    studentId={row.studentId}
                    studentName={row.name}
                  />
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={FileBarChart}
        title={translate("title")}
        description={translate("subtitle")}
        meta={
          <span className="text-muted-foreground text-xs">
            {translate("scopeLine", {
              window: windowLabel,
              location: locationLabel,
              time: formatUpdatedTime(now),
            })}
          </span>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <a href={exportHref} download>
                <Download aria-hidden="true" className="size-4" />
                {translate("exportCsv")}
              </a>
            </Button>
            <PrintButton />
          </>
        }
      />

      <div className="flex flex-col gap-4 print:hidden">
        <div
          role="navigation"
          aria-label={translate("tabs.ariaLabel")}
          className="bg-card border-border/60 flex flex-wrap gap-2 rounded-xl border p-2 shadow-sm"
        >
          {tabs.map((item) => (
            <Button
              key={item.key}
              asChild
              variant={item.key === tab ? "default" : "ghost"}
              size="sm"
            >
              <Link
                href={buildHref({ tab: item.key })}
                aria-current={item.key === tab ? "page" : undefined}
              >
                {item.label}
                <Badge
                  variant="secondary"
                  className={
                    item.key === tab
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }
                >
                  {item.count}
                </Badge>
              </Link>
            </Button>
          ))}
        </div>

        <form>
          <input type="hidden" name="tab" value={tab} />
          {tab !== "attendance" ? (
            <input type="hidden" name="days" value={days} />
          ) : null}
          {tab !== "revenue" ? (
            <input type="hidden" name="months" value={months} />
          ) : null}
          <FilterBar>
            {tab === "attendance" ? (
              <FilterField
                label={translate("filters.window")}
                htmlFor="reports-days"
              >
                <AutoSubmitSelect
                  name="days"
                  id="reports-days"
                  defaultValue={String(days)}
                  className="w-44"
                  ariaLabel={translate("filters.windowAria")}
                  options={REPORT_DAY_WINDOWS.map((value) => ({
                    value: String(value),
                    label: translate("windows.lastDays", { days: value }),
                  }))}
                />
              </FilterField>
            ) : null}
            {tab === "revenue" ? (
              <FilterField
                label={translate("filters.window")}
                htmlFor="reports-months"
              >
                <AutoSubmitSelect
                  name="months"
                  id="reports-months"
                  defaultValue={String(months)}
                  className="w-44"
                  ariaLabel={translate("filters.windowAria")}
                  options={REPORT_MONTH_WINDOWS.map((value) => ({
                    value: String(value),
                    label: translate("windows.lastMonths", { months: value }),
                  }))}
                />
              </FilterField>
            ) : null}
            <FilterField
              label={translate("filters.location")}
              htmlFor="reports-location"
            >
              <AutoSubmitSelect
                name="location"
                id="reports-location"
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
            <span className="text-muted-foreground ms-auto self-end pb-2 text-xs">
              {windowLabel} ·{" "}
              {translate("filters.lastUpdated", {
                time: formatUpdatedTime(now),
              })}
            </span>
          </FilterBar>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <ScoreStatCard
          label={translate("stats.averageAttendance")}
          score={
            attendance.averageRatePercent !== null
              ? attendance.averageRatePercent / 100
              : null
          }
          icon={<Gauge aria-hidden="true" className="size-4" />}
          note={translate("stats.averageAttendanceNote", { days })}
        />
        <StatCard
          label={translate("stats.collected")}
          value={revenue.totalCollectedCents / 100}
          formattedValue={formatMoney(revenue.totalCollectedCents)}
          tone="success"
          icon={<Receipt aria-hidden="true" className="size-4" />}
          note={translate("stats.collectedNote", { months })}
        />
        <StatCard
          label={translate("stats.recurring")}
          value={revenue.recurring.monthlyCents / 100}
          formattedValue={formatMoney(revenue.recurring.monthlyCents)}
          tone="accent"
          icon={<Repeat aria-hidden="true" className="size-4" />}
          note={translate("stats.recurringNote", {
            count: revenue.recurring.activeEnrollments,
          })}
        />
      </div>

      {tab === "attendance" ? (
        <SectionCard
          title={translate("attendance.title")}
          description={
            <>
              {translate("attendance.description", { days })}{" "}
              {attendance.averageRatePercent !== null
                ? translate("attendance.average", {
                    percent: formatPercent(attendance.averageRatePercent / 100),
                  })
                : ""}
            </>
          }
          actions={
            <Button
              asChild
              variant="outline"
              size="sm"
              className="print:hidden"
            >
              <a
                href={`/api/reports/attendance-rates${scopeQuery(new URLSearchParams({ days: String(days) }))}`}
                download
              >
                <Download aria-hidden="true" className="size-4" />
                {translate("exportCsv")}
              </a>
            </Button>
          }
        >
          {attendance.rows.length === 0 ? (
            <EmptyState
              icon="reports"
              title={translate("attendance.empty")}
              description=""
              compact
            />
          ) : (
            <div className="flex flex-col gap-4">
              {ratedCount > 0 ? (
                <div className="flex flex-col gap-2">
                  <StackedProgressBar
                    label={translate("attendance.distribution")}
                    segments={[
                      {
                        value: attendanceBands.high,
                        tone: "rag-green",
                        label: translate("attendance.bandHigh"),
                      },
                      {
                        value: attendanceBands.medium,
                        tone: "rag-amber",
                        label: translate("attendance.bandMedium"),
                      },
                      {
                        value: attendanceBands.low,
                        tone: "rag-red",
                        label: translate("attendance.bandLow"),
                      },
                    ]}
                  />
                  <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    <span>
                      {translate("attendance.bandHigh")}: {attendanceBands.high}
                    </span>
                    <span>
                      {translate("attendance.bandMedium")}:{" "}
                      {attendanceBands.medium}
                    </span>
                    <span>
                      {translate("attendance.bandLow")}: {attendanceBands.low}
                    </span>
                  </div>
                </div>
              ) : null}
              <TableFrame embedded>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{translate("attendance.student")}</TableHead>
                      <TableHead className="text-end">
                        {translate("attendance.attended")}
                      </TableHead>
                      <TableHead className="text-end">
                        {translate("attendance.eligible")}
                      </TableHead>
                      <TableHead className="text-end">
                        {translate("attendance.rate")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendance.rows.map((row) => (
                      <TableRow key={row.studentId}>
                        <TableCell>
                          {canViewStudents ? (
                            <UiLink
                              href={`/students/${row.studentId}`}
                              dir="auto"
                            >
                              {row.name}
                            </UiLink>
                          ) : (
                            <span dir="auto">{row.name}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">
                          {row.attended}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">
                          {row.eligible}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">
                          {row.ratePercent === null
                            ? "—"
                            : formatPercent(row.ratePercent / 100)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableFrame>
            </div>
          )}
        </SectionCard>
      ) : null}

      {tab === "celebrations" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard
            title={translate("birthdays.title")}
            description={translate("birthdays.description")}
            actions={
              <Button
                asChild
                variant="outline"
                size="sm"
                className="print:hidden"
              >
                <a
                  href={`/api/reports/celebrations${scopeQuery(new URLSearchParams({ variant: "birthdays" }))}`}
                  download
                >
                  <Download aria-hidden="true" className="size-4" />
                  {translate("exportCsv")}
                </a>
              </Button>
            }
          >
            {celebrations.birthdays.length === 0 ? (
              <EmptyState
                icon="reports"
                title={translate("birthdays.empty")}
                description=""
                compact
              />
            ) : (
              renderCelebrationRows(celebrations.birthdays, "birthdays")
            )}
          </SectionCard>

          <SectionCard
            title={translate("anniversaries.title")}
            description={translate("anniversaries.description")}
            actions={
              <Button
                asChild
                variant="outline"
                size="sm"
                className="print:hidden"
              >
                <a
                  href={`/api/reports/celebrations${scopeQuery(new URLSearchParams({ variant: "anniversaries" }))}`}
                  download
                >
                  <Download aria-hidden="true" className="size-4" />
                  {translate("exportCsv")}
                </a>
              </Button>
            }
          >
            {celebrations.anniversaries.length === 0 ? (
              <EmptyState
                icon="reports"
                title={translate("anniversaries.empty")}
                description=""
                compact
              />
            ) : (
              renderCelebrationRows(celebrations.anniversaries, "anniversaries")
            )}
          </SectionCard>
        </div>
      ) : null}

      {tab === "revenue" ? (
        <SectionCard
          title={translate("revenue.title")}
          description={
            <>
              {translate("revenue.description", {
                months,
                total: formatMoney(revenue.totalCollectedCents),
              })}
              {locationId ? ` ${translate("filters.locationHint")}` : ""}
            </>
          }
          actions={
            <Button
              asChild
              variant="outline"
              size="sm"
              className="print:hidden"
            >
              <a
                href={`/api/reports/revenue${scopeQuery(new URLSearchParams({ months: String(months) }))}`}
                download
              >
                <Download aria-hidden="true" className="size-4" />
                {translate("exportCsv")}
              </a>
            </Button>
          }
        >
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="border-border/60 bg-muted/30 rounded-lg border p-4">
                <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("revenue.recurringLabel")}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {formatMoney(revenue.recurring.monthlyCents)}
                </p>
                <p className="text-muted-foreground text-xs">
                  {translate("revenue.activeEnrollments", {
                    count: revenue.recurring.activeEnrollments,
                  })}
                </p>
              </div>
              <div className="border-border/60 bg-muted/30 rounded-lg border p-4">
                <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("revenue.collectedLabel", { months })}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {formatMoney(revenue.totalCollectedCents)}
                </p>
              </div>
              <div className="border-border/60 bg-warning/5 rounded-lg border p-4">
                <div className="flex items-center gap-2">
                  <Wallet
                    aria-hidden="true"
                    className="text-warning-text size-4"
                  />
                  <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                    {translate("revenue.outstandingLabel")}
                  </p>
                </div>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {formatMoney(revenue.outstandingCents)}
                </p>
                <p className="text-muted-foreground text-xs">
                  {translate("revenue.outstandingNote", {
                    count: revenue.outstandingInvoices,
                  })}
                </p>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-medium">
                {translate("revenue.byPlan")}
              </h3>
              {revenue.byPlan.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {translate("revenue.noPayments")}
                </p>
              ) : (
                <TableFrame embedded>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{translate("revenue.plan")}</TableHead>
                        <TableHead className="text-end">
                          {translate("revenue.payments")}
                        </TableHead>
                        <TableHead className="text-end">
                          {translate("revenue.collected")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {revenue.byPlan.map((row) => (
                        <TableRow key={row.planId ?? "other"}>
                          <TableCell dir="auto">{row.planName}</TableCell>
                          <TableCell className="text-end tabular-nums">
                            {row.payments}
                          </TableCell>
                          <TableCell className="text-end tabular-nums">
                            {formatMoney(row.collectedCents)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableFrame>
              )}
            </div>

            {revenue.recurring.byPlan.length > 0 ? (
              <div>
                <h3 className="mb-2 text-sm font-medium">
                  {translate("revenue.recurringByPlan")}
                </h3>
                <TableFrame embedded>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{translate("revenue.plan")}</TableHead>
                        <TableHead>{translate("revenue.billing")}</TableHead>
                        <TableHead className="text-end">
                          {translate("revenue.enrollments")}
                        </TableHead>
                        <TableHead className="text-end">
                          {translate("revenue.monthly")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {revenue.recurring.byPlan.map((row) => (
                        <TableRow key={row.planId}>
                          <TableCell dir="auto">{row.planName}</TableCell>
                          <TableCell>
                            {row.billingPeriod
                              ? translateMemberships(
                                  `billingPeriod.${row.billingPeriod}`,
                                )
                              : "—"}
                          </TableCell>
                          <TableCell className="text-end tabular-nums">
                            {row.activeEnrollments}
                          </TableCell>
                          <TableCell className="text-end tabular-nums">
                            {formatMoney(row.monthlyCents)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableFrame>
              </div>
            ) : null}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}
