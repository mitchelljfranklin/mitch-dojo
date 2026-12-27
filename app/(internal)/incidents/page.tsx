import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  List,
  RotateCcw,
  ShieldAlert,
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
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { requirePermission } from "@/lib/auth";
import {
  countOpenIncidents,
  listIncidentFormOptions,
  listIncidents,
} from "@/lib/db/incidents";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { cn, incidentSeverityTintClass } from "@/lib/utils";

import { incidentStatusTintClass } from "./incident-tone";
import { NewIncidentSheet } from "./new-incident-sheet";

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
  const query = await searchParams;
  const translate = await getTranslations("Incidents");
  const formatter = await getFormatter();
  const statusFilter =
    query.status === "CLOSED"
      ? "CLOSED"
      : query.status === "OPEN"
        ? "OPEN"
        : undefined;

  const [incidents, openCount, options] = await Promise.all([
    listIncidents(statusFilter ? { status: statusFilter } : undefined),
    countOpenIncidents(),
    canManage ? listIncidentFormOptions() : Promise.resolve(null),
  ]);
  const formatDate = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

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
                href="/incidents?status=OPEN"
                aria-current={statusFilter === "OPEN" ? "page" : undefined}
              >
                <FolderOpen aria-hidden="true" className="size-4" />
                {translate("filters.open", { count: openCount })}
              </Link>
            </Button>
            <Button
              asChild
              variant={statusFilter === "CLOSED" ? "default" : "outline"}
            >
              <Link
                href="/incidents?status=CLOSED"
                aria-current={statusFilter === "CLOSED" ? "page" : undefined}
              >
                <CheckCircle2 aria-hidden="true" className="size-4" />
                {translate("filters.closed")}
              </Link>
            </Button>
            <Button asChild variant={statusFilter ? "outline" : "default"}>
              <Link
                href="/incidents"
                aria-current={statusFilter ? undefined : "page"}
              >
                <List aria-hidden="true" className="size-4" />
                {translate("filters.all")}
              </Link>
            </Button>
            {canManage && options ? (
              <NewIncidentSheet
                students={options.students}
                locations={options.locations}
                defaultOpen={query.new === "1"}
              />
            ) : null}
          </>
        }
      />

      <SectionCard title={translate("bookTitle")} flush>
        {incidents.length === 0 ? (
          <EmptyState
            icon="incidents"
            title={
              statusFilter ? translate("emptyFiltered") : translate("empty")
            }
            description=""
            compact
            action={
              statusFilter ? (
                <Button asChild size="sm" variant="outline">
                  <Link href="/incidents">
                    <RotateCcw aria-hidden="true" className="size-4" />
                    {translate("filters.all")}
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
                    <TableCell className="tabular-nums">
                      {formatDate(incident.occurredAt)}
                    </TableCell>
                    <TableCell className="font-medium" dir="auto">
                      {incident.title}
                    </TableCell>
                    <TableCell className="hidden md:table-cell" dir="auto">
                      {incident.studentName ?? "—"}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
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
