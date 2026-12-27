import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatCard } from "@/components/stat-card";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { BarChart3, CreditCard, Receipt, Target, Users } from "lucide-react";
import { AttendanceChart } from "@/components/analytics-attendance-chart";
import { RevenueChart } from "@/components/analytics-revenue-chart";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { parseIdParam } from "@/lib/query-params";
import {
  getAnalyticsOverview,
  getAttendanceTrend,
  getAtRiskStudents,
  getMembersPerLocation,
  getRevenueTrend,
} from "@/lib/db/analytics";
import { listAssignableLocations } from "@/lib/db/locations";
import { getMembershipsSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Analytics");
  return { title: translate("metaTitle") };
}

type AnalyticsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function AnalyticsPage({
  searchParams,
}: AnalyticsPageProps) {
  await requirePermission(PERMISSIONS.ANALYTICS_VIEW);

  const query = await searchParams;
  const translate = await getTranslations("Analytics");
  const formatter = await getFormatter();
  const locations = await listAssignableLocations();
  const requestedLocationId = parseIdParam(query.location);
  const locationId =
    requestedLocationId &&
    locations.some((location) => location.id === requestedLocationId)
      ? requestedLocationId
      : undefined;

  const [
    overview,
    attendanceTrend,
    revenueTrend,
    atRisk,
    perLocation,
    { currency },
  ] = await Promise.all([
    getAnalyticsOverview(),
    getAttendanceTrend(12, locationId),
    getRevenueTrend(6, locationId),
    getAtRiskStudents(14, 10),
    getMembersPerLocation(),
    getMembershipsSettings(),
  ]);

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

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs segments={[{ label: translate("title") }]} />
      <PageHeader
        icon={BarChart3}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <form>
        <FilterBar>
          <FilterField
            label={translate("locations.location")}
            htmlFor="analytics-location"
          >
            <AutoSubmitSelect
              name="location"
              id="analytics-location"
              defaultValue={locationId ?? "ALL"}
              className="w-56"
              ariaLabel={translate("filters.locationAria")}
              options={[
                { value: "ALL", label: translate("filters.allLocations") },
                ...locations.map((location) => ({
                  value: location.id,
                  label: location.name,
                })),
              ]}
            />
          </FilterField>
        </FilterBar>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={translate("stats.activeMembers")}
          value={overview.activeStudents}
          tone="accent"
          icon={<Users aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("stats.trials")}
          value={overview.trialStudents}
          tone="info"
          icon={<Target aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("stats.activeMemberships")}
          value={overview.activeEnrollments}
          icon={<CreditCard aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("stats.revenue")}
          value={overview.revenueThisMonthCents / 100}
          formattedValue={formatMoney(overview.revenueThisMonthCents)}
          tone="success"
          icon={<Receipt aria-hidden="true" className="size-4" />}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <AttendanceChart data={attendanceData} />
        <div className="flex flex-col gap-2">
          {locationId ? (
            <p className="text-muted-foreground text-xs">
              {translate("filters.locationHint")}
            </p>
          ) : null}
          <RevenueChart data={revenueData} />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title={translate("retention.title")}
          description={translate("retention.description")}
        >
          {atRisk.length === 0 ? (
            <EmptyState
              icon="students"
              title={translate("retention.empty")}
              description=""
              compact
            />
          ) : (
            <div className="flex flex-col gap-2">
              {atRisk.map((row) => (
                <Link
                  key={row.studentId}
                  href={`/students/${row.studentId}`}
                  className="hover:bg-accent/40 focus-visible:ring-ring/50 flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm outline-none focus-visible:ring-2"
                >
                  <span className="min-w-0 font-medium break-words" dir="auto">
                    {row.name}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-muted-foreground text-xs">
                      {row.lastAttendedAt
                        ? translate("retention.lastSeen", {
                            date: formatDate(row.lastAttendedAt),
                          })
                        : translate("retention.joined", {
                            days: row.daysSince,
                          })}
                    </span>
                    <Badge
                      variant="secondary"
                      className="bg-warning/10 text-warning-text"
                    >
                      {translate("retention.days", {
                        count: row.daysSince,
                      })}
                    </Badge>
                  </span>
                </Link>
              ))}
            </div>
          )}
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
