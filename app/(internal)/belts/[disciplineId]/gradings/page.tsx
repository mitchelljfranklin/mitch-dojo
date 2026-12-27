import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Award, ExternalLink } from "lucide-react";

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
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { DataTableShell, TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getDiscipline } from "@/lib/db/belts";
import { listGradingEvents } from "@/lib/db/gradings";
import { listAssignableLocations } from "@/lib/db/locations";

import { NewGradingEventSheet } from "./new-grading-event-sheet";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Belts.gradings");
  return { title: translate("metaTitle") };
}

type GradingsPageProps = {
  params: Promise<{ disciplineId: string }>;
};

export default async function GradingsPage({ params }: GradingsPageProps) {
  const user = await requirePermission(PERMISSIONS.BELTS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts.gradings");
  const translateBelts = await getTranslations("Belts");
  const formatter = await getFormatter();
  const { disciplineId } = await params;
  const [discipline, events, locations] = await Promise.all([
    getDiscipline(disciplineId),
    listGradingEvents(disciplineId),
    listAssignableLocations(),
  ]);
  if (!discipline) {
    notFound();
  }
  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateBelts("title"), href: "/belts" },
          { label: discipline.name, href: `/belts/${disciplineId}` },
          { label: translate("metaTitle") },
        ]}
      />
      <PageHeader
        icon={Award}
        title={translate("title", { name: discipline.name })}
        description={translate("subtitle")}
        actions={
          canEdit ? (
            <NewGradingEventSheet
              disciplineId={disciplineId}
              disciplineName={discipline.name}
              locations={locations.map((location) => ({
                id: location.id,
                name: location.name,
              }))}
            />
          ) : undefined
        }
      />

      <DataTableShell
        title={translate("eventsTitle")}
        description={translate("eventsDescription")}
      >
        {events.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon="belts"
              title={translate("empty")}
              description=""
              compact
            />
          </div>
        ) : (
          <TableFrame embedded>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{translate("table.date")}</TableHead>
                  <TableHead>{translate("table.name")}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {translate("table.location")}
                  </TableHead>
                  <TableHead className="hidden sm:table-cell">
                    {translate("table.promoted")}
                  </TableHead>
                  <TableHead>{translate("table.status")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{translate("table.open")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="text-sm font-medium whitespace-nowrap tabular-nums">
                      {formatDay(event.date)}
                    </TableCell>
                    <TableCell className="text-sm" dir="auto">
                      {event.name}
                    </TableCell>
                    <TableCell className="hidden text-sm md:table-cell">
                      {event.locationName ?? "—"}
                    </TableCell>
                    <TableCell className="hidden text-sm tabular-nums sm:table-cell">
                      {event.promotedCount}/{event.studentCount}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={
                          event.status === "OPEN"
                            ? "bg-info/10 text-info-text text-xs"
                            : "bg-muted text-muted-foreground text-xs"
                        }
                      >
                        {translate(`status.${event.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={`/belts/${disciplineId}/gradings/${event.id}`}
                        >
                          <ExternalLink aria-hidden="true" className="size-4" />
                          {translate("table.open")}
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
