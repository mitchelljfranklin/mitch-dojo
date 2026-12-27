import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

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
import { SectionCard } from "@/components/section-card";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { Award } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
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
  await requirePermission(PERMISSIONS.BELTS_VIEW);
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
          <NewGradingEventSheet
            disciplineId={disciplineId}
            disciplineName={discipline.name}
            locations={locations.map((location) => ({
              id: location.id,
              name: location.name,
            }))}
          />
        }
      />

      <SectionCard
        title={translate("eventsTitle")}
        description={translate("eventsDescription")}
      >
        {events.length === 0 ? (
          <EmptyState
            icon="belts"
            title={translate("empty")}
            description=""
            compact
          />
        ) : (
          <TableFrame>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{translate("table.date")}</TableHead>
                  <TableHead>{translate("table.name")}</TableHead>
                  <TableHead>{translate("table.location")}</TableHead>
                  <TableHead>{translate("table.promoted")}</TableHead>
                  <TableHead>{translate("table.status")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{translate("table.open")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="text-sm font-medium">
                      {formatDay(event.date)}
                    </TableCell>
                    <TableCell className="text-sm">{event.name}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {event.locationName ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {event.promotedCount}/{event.studentCount}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          event.status === "OPEN" ? "secondary" : "outline"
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
      </SectionCard>
    </div>
  );
}
