import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  Activity,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  HeartPulse,
  List,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";

import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { FilterField } from "@/components/filter-bar";
import { FilterSearchBar } from "@/components/filter-search-bar";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { SectionCard } from "@/components/section-card";
import { StatCard } from "@/components/stat-card";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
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
import { requirePermission } from "@/lib/auth";
import {
  getIncidentSummary,
  listIncidentFormOptions,
  listIncidentLocations,
  listIncidents,
} from "@/lib/db/incidents";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  INCIDENT_SEVERITIES,
  incidentHasTime,
  parseIncidentSeverity,
  parseIncidentStatusFilter,
  type IncidentStatusValue,
} from "@/lib/schemas/incident";
import { cn, incidentSeverityTintClass } from "@/lib/utils";

import { incidentStatusTintClass } from "./incident-tone";
import { NewIncidentSheet } from "./new-incident-sheet";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Incidents");
  return { title: translate("metaTitle") };
}

type IncidentsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function IncidentsPage({
  searchParams,
}: IncidentsPageProps) {
  const user = await requirePermission(PERMISSIONS.INCIDENTS_VIEW);
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.INCIDENTS_MANAGE,
  );
  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Incidents");
  const formatter = await getFormatter();
  const statusFilter = parseIncidentStatusFilter(query.status);
  const severityFilter = parseIncidentSeverity(query.severity);
  const searchTerm = (query.q ?? "").trim().slice(0, 100);

  const [summary, locations, options] = await Promise.all([
    getIncidentSummary(),
    listIncidentLocations(),
    canManage ? listIncidentFormOptions() : Promise.resolve(null),
  ]);
  const locationFilter = locations.some(
    (location) => location.id === query.locationId,
  )
    ? query.locationId
    : undefined;
  const incidents = await listIncidents({
    status: statusFilter,
    severity: severityFilter,
    locationId: locationFilter,
    query: searchTerm || undefined,
  });
  const hasFilters =
    Boolean(statusFilter) ||
    Boolean(severityFilter) ||
    Boolean(locationFilter) ||
    searchTerm.length > 0;

  const formatDate = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const formatTime = (value: Date) =>
    formatter.dateTime(value, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "UTC",
    });
  const occurredLabel = (value: Date) =>
    incidentHasTime(value)
      ? `${formatDate(value)} · ${formatTime(value)}`
      : formatDate(value);

  function incidentsHref(status: IncidentStatusValue | null): string {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (severityFilter) params.set("severity", severityFilter);
    if (locationFilter) params.set("locationId", locationFilter);
    if (searchTerm) params.set("q", searchTerm);
    const queryString = params.toString();
    return queryString ? `/incidents?${queryString}` : "/incidents";
  }

  const exportParams = new URLSearchParams();
  if (searchTerm) exportParams.set("q", searchTerm);
  if (statusFilter) exportParams.set("status", statusFilter);
  if (severityFilter) exportParams.set("severity", severityFilter);
  if (locationFilter) exportParams.set("locationId", locationFilter);
  const exportQuery = exportParams.toString();
  const exportHref = `/api/incidents/export${exportQuery ? `?${exportQuery}` : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={ShieldAlert}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            <Button
              asChild
              variant={statusFilter === "OPEN" ? "default" : "outline"}
            >
              <Link
                href={incidentsHref("OPEN")}
                aria-current={statusFilter === "OPEN" ? "page" : undefined}
              >
                <FolderOpen aria-hidden="true" className="size-4" />
                {translate("filters.open", { count: summary.open })}
              </Link>
            </Button>
            <Button
              asChild
              variant={statusFilter === "CLOSED" ? "default" : "outline"}
            >
              <Link
                href={incidentsHref("CLOSED")}
                aria-current={statusFilter === "CLOSED" ? "page" : undefined}
              >
                <CheckCircle2 aria-hidden="true" className="size-4" />
                {translate("filters.closedCount", { count: summary.closed })}
              </Link>
            </Button>
            <Button asChild variant={statusFilter ? "outline" : "default"}>
              <Link
                href={incidentsHref(null)}
                aria-current={statusFilter ? undefined : "page"}
              >
                <List aria-hidden="true" className="size-4" />
                {translate("filters.allCount", { count: summary.total })}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <a href={exportHref} download>
                <Download aria-hidden="true" className="size-4" />
                {translate("actions.export")}
              </a>
            </Button>
            <PrintButton />
            {canManage && options ? (
              <NewIncidentSheet
                students={options.students}
                locations={options.locations}
                reportedByName={user.name ?? user.email ?? ""}
              />
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={translate("stats.open")}
          value={summary.open}
          tone={summary.open > 0 ? "warning" : "neutral"}
          note={translate("stats.openNote", {
            serious: summary.openSeverity.SERIOUS,
          })}
          icon={<FolderOpen aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("stats.medical")}
          value={summary.medicalAttention}
          tone={summary.medicalAttention > 0 ? "danger" : "neutral"}
          note={translate("stats.medicalNote", {
            open: summary.openMedicalAttention,
          })}
          icon={<HeartPulse aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("stats.month")}
          value={summary.totalThisMonth}
          tone="accent"
          note={translate("stats.monthNote", { total: summary.total })}
          icon={<Activity aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("stats.closed")}
          value={summary.closed}
          tone="success"
          icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
          {translate("summary.severityMix")}
        </span>
        {INCIDENT_SEVERITIES.map((severity) => (
          <Badge
            key={severity}
            variant="secondary"
            className={cn(
              "text-xs tabular-nums",
              incidentSeverityTintClass(severity),
            )}
          >
            {translate(`severity.${severity}`)} {summary.severity[severity]}
          </Badge>
        ))}
      </div>

      <form className="print:hidden">
        {statusFilter ? (
          <input type="hidden" name="status" value={statusFilter} />
        ) : null}
        <FilterSearchBar
          buttonLabel={translate("filters.filter")}
          search={
            <FilterField
              label={translate("filters.search")}
              htmlFor="incident-search"
            >
              <Input
                id="incident-search"
                name="q"
                placeholder={translate("filters.searchPlaceholder")}
                defaultValue={searchTerm}
                className="w-56"
              />
            </FilterField>
          }
          trailing={
            <>
              <FilterField
                label={translate("filters.severity")}
                htmlFor="incident-severity-filter"
              >
                <AutoSubmitSelect
                  name="severity"
                  defaultValue={severityFilter ?? ""}
                  key={`severity-${severityFilter ?? ""}`}
                  emptyOptionLabel={translate("filters.allSeverities")}
                  id="incident-severity-filter"
                  className="w-40"
                  ariaLabel={translate("filters.severityAria")}
                  options={INCIDENT_SEVERITIES.map((severity) => ({
                    value: severity,
                    label: translate(`severity.${severity}`),
                  }))}
                />
              </FilterField>
              <FilterField
                label={translate("filters.location")}
                htmlFor="incident-location-filter"
              >
                <AutoSubmitSelect
                  name="locationId"
                  defaultValue={locationFilter ?? ""}
                  key={`location-${locationFilter ?? ""}`}
                  emptyOptionLabel={translate("filters.allLocations")}
                  id="incident-location-filter"
                  className="w-44"
                  ariaLabel={translate("filters.locationAria")}
                  options={locations.map((location) => ({
                    value: location.id,
                    label: location.name,
                  }))}
                />
              </FilterField>
              {hasFilters ? (
                <Button asChild variant="ghost" size="sm">
                  <Link href="/incidents">
                    <RotateCcw aria-hidden="true" className="size-4" />
                    {translate("filters.clear")}
                  </Link>
                </Button>
              ) : null}
            </>
          }
        />
      </form>

      <SectionCard
        title={translate("bookTitle")}
        description={translate("bookDescription", {
          count: incidents.length,
          total: summary.total,
        })}
        flush
      >
        {incidents.length === 0 ? (
          <EmptyState
            icon="incidents"
            title={hasFilters ? translate("emptyFiltered") : translate("empty")}
            description=""
            compact
            action={
              hasFilters ? (
                <Button asChild size="sm" variant="outline">
                  <Link href="/incidents">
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
                  <TableHead>{translate("table.date")}</TableHead>
                  <TableHead>{translate("table.title")}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {translate("table.student")}
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">
                    {translate("table.location")}
                  </TableHead>
                  <TableHead>{translate("table.severity")}</TableHead>
                  <TableHead>{translate("table.status")}</TableHead>
                  <TableHead className="hidden xl:table-cell">
                    {translate("table.reportedBy")}
                  </TableHead>
                  <TableHead className="text-end">
                    <span className="sr-only">
                      {translate("table.actions")}
                    </span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {incidents.map((incident) => (
                  <TableRow key={incident.id}>
                    <TableCell className="text-sm tabular-nums">
                      <span className="whitespace-nowrap">
                        {occurredLabel(incident.occurredAt)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <span className="font-medium" dir="auto">
                          {incident.title}
                        </span>
                        {incident.medicalAttentionRequired ? (
                          <Badge
                            variant="secondary"
                            className="bg-destructive/10 text-destructive-text text-xs"
                          >
                            {translate("table.medicalAttention")}
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell" dir="auto">
                      {incident.studentName ?? "—"}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell" dir="auto">
                      {incident.locationName ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={cn(
                          "text-xs",
                          incidentSeverityTintClass(incident.severity),
                        )}
                      >
                        {translate(`severity.${incident.severity}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={cn(
                          "text-xs",
                          incidentStatusTintClass(incident.status),
                        )}
                      >
                        {translate(`status.${incident.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className="hidden text-sm xl:table-cell"
                      dir="auto"
                    >
                      {incident.reportedByName ?? "—"}
                    </TableCell>
                    <TableCell className="text-end">
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/incidents/${incident.id}`}>
                          <ExternalLink aria-hidden="true" className="size-4" />
                          {translate("table.view")}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        )}
      </SectionCard>
    </div>
  );
}
