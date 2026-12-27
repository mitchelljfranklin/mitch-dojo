import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Download, FileBarChart, Gauge, Receipt, Repeat } from "lucide-react";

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
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { SectionCard } from "@/components/section-card";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { StackedProgressBar } from "@/components/progress-bar";
import { ScoreStatCard, StatCard } from "@/components/stat-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getMembershipsSettings } from "@/lib/settings";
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

const ATTENDANCE_WINDOW_DAYS = 30;
const REVENUE_WINDOW_MONTHS = 6;

export default async function ReportsPage() {
  await requirePermission(PERMISSIONS.ANALYTICS_VIEW);
  const translate = await getTranslations("Reports");
  const translateMemberships = await getTranslations("Memberships");
  const formatter = await getFormatter();

  const [attendance, celebrations, revenue, memberships] = await Promise.all([
    getAttendanceRates(ATTENDANCE_WINDOW_DAYS),
    getCelebrations(),
    getRevenueReport(REVENUE_WINDOW_MONTHS),
    getMembershipsSettings(),
  ]);
  const currency = memberships.currency;
  const formatMoney = (cents: number) =>
    formatter.number(cents / 100, { style: "currency", currency });
  const formatPercent = (ratio: number) =>
    formatter.number(ratio, { style: "percent", maximumFractionDigits: 0 });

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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={FileBarChart}
        title={translate("title")}
        description={translate("subtitle")}
        actions={<PrintButton />}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <ScoreStatCard
          label={translate("stats.averageAttendance")}
          score={
            attendance.averageRatePercent !== null
              ? attendance.averageRatePercent / 100
              : null
          }
          icon={<Gauge aria-hidden="true" className="size-4" />}
          note={translate("stats.averageAttendanceNote", {
            days: ATTENDANCE_WINDOW_DAYS,
          })}
        />
        <StatCard
          label={translate("stats.collected")}
          value={revenue.totalCollectedCents / 100}
          formattedValue={formatMoney(revenue.totalCollectedCents)}
          tone="success"
          icon={<Receipt aria-hidden="true" className="size-4" />}
          note={translate("stats.collectedNote", {
            months: REVENUE_WINDOW_MONTHS,
          })}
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

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard
          className="lg:col-span-2"
          title={translate("attendance.title")}
          description={
            <>
              {translate("attendance.description", {
                days: ATTENDANCE_WINDOW_DAYS,
              })}{" "}
              {attendance.averageRatePercent !== null
                ? translate("attendance.average", {
                    percent: formatPercent(attendance.averageRatePercent / 100),
                  })
                : ""}
            </>
          }
          actions={
            <Button asChild variant="outline" size="sm">
              <a href="/api/reports/attendance-rates" download>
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
                          <UiLink
                            href={`/students/${row.studentId}`}
                            dir="auto"
                          >
                            {row.name}
                          </UiLink>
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

        <div className="flex flex-col gap-4">
          <SectionCard
            title={translate("birthdays.title")}
            description={translate("birthdays.description")}
            actions={
              <Button asChild variant="outline" size="sm">
                <a href="/api/reports/celebrations?variant=birthdays" download>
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
              <ul className="flex flex-col gap-2 text-sm">
                {celebrations.birthdays.map((row) => (
                  <li
                    key={row.studentId}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <UiLink href={`/students/${row.studentId}`} dir="auto">
                      {row.name}
                    </UiLink>
                    <span className="text-muted-foreground text-xs">
                      {translate("birthdays.day", {
                        day: row.day,
                        years: row.years,
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title={translate("anniversaries.title")}
            description={translate("anniversaries.description")}
            actions={
              <Button asChild variant="outline" size="sm">
                <a
                  href="/api/reports/celebrations?variant=anniversaries"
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
              <ul className="flex flex-col gap-2 text-sm">
                {celebrations.anniversaries.map((row) => (
                  <li
                    key={row.studentId}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <UiLink href={`/students/${row.studentId}`} dir="auto">
                      {row.name}
                    </UiLink>
                    <span className="text-muted-foreground text-xs">
                      {translate("anniversaries.day", {
                        day: row.day,
                        years: row.years,
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      <SectionCard
        title={translate("revenue.title")}
        description={translate("revenue.description", {
          months: REVENUE_WINDOW_MONTHS,
          total: formatMoney(revenue.totalCollectedCents),
        })}
        actions={
          <Button asChild variant="outline" size="sm">
            <a href="/api/reports/revenue" download>
              <Download aria-hidden="true" className="size-4" />
              {translate("exportCsv")}
            </a>
          </Button>
        }
      >
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-2">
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
                {translate("revenue.collectedLabel", {
                  months: REVENUE_WINDOW_MONTHS,
                })}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatMoney(revenue.totalCollectedCents)}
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
    </div>
  );
}
