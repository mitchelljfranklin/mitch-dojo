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
import { EmptyState } from "@/components/empty-state";
import { FlashToast } from "@/components/flash-toast";
import { InfoCallout } from "@/components/info-callout";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { TableFrame } from "@/components/data-table-shell";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getDisciplineProgress, getDisciplineWithBelts } from "@/lib/db/belts";
import { listGradingEvents } from "@/lib/db/gradings";
import { listAssignableLocations } from "@/lib/db/locations";

import { BeltLadderManager } from "./belt-ladder-manager";
import { NewGradingEventSheet } from "./gradings/new-grading-event-sheet";
import { ProgressTable } from "./progress-table";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Belts");
  return { title: translate("discipline.metaTitle") };
}

type DisciplineProgressPageProps = {
  params: Promise<{ disciplineId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

type DisciplineTab = "ladder" | "progress" | "gradings";

export default async function DisciplineProgressPage({
  params,
  searchParams,
}: DisciplineProgressPageProps) {
  const user = await requirePermission(PERMISSIONS.BELTS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts");
  const translateGradings = await getTranslations("Belts.gradings");
  const formatter = await getFormatter();

  const { disciplineId } = await params;
  const query = normalizeSearchParams(await searchParams);
  const activeTab: DisciplineTab =
    query.tab === "ladder" || query.tab === "gradings" ? query.tab : "progress";
  const [progress, withBelts, events, locations] = await Promise.all([
    getDisciplineProgress(disciplineId),
    getDisciplineWithBelts(disciplineId),
    listGradingEvents(disciplineId),
    canEdit ? listAssignableLocations() : Promise.resolve([]),
  ]);
  if (!progress.discipline || !withBelts) {
    notFound();
  }

  const belts = progress.belts.map((belt) => ({
    id: belt.id,
    name: belt.name,
    colorHex: belt.colorHex,
    order: belt.order,
    requiredTrainings: belt.requiredTrainings,
  }));
  const eligibleCount = progress.rows.filter((row) => row.isEligible).length;
  const gradingCandidates = progress.rows
    .filter((row) => row.isEligible && row.nextBeltName)
    .map((row) => ({
      studentId: row.studentId,
      name: row.name,
      currentBeltName: row.currentBeltName,
      nextBeltName: row.nextBeltName!,
      trainingsTotal: row.trainingsTotal,
      requiredTrainings: row.requiredTrainings,
    }));
  const openEvents = events
    .filter((event) => event.status === "OPEN")
    .map((event) => ({ id: event.id, name: event.name }));
  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  const tabs: { key: DisciplineTab; label: string; count: number }[] = [
    {
      key: "progress",
      label: translate("discipline.tabs.progress"),
      count: progress.rows.length,
    },
    {
      key: "ladder",
      label: translate("discipline.tabs.ladder"),
      count: progress.belts.length,
    },
    {
      key: "gradings",
      label: translate("discipline.tabs.gradings"),
      count: events.length,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translate("title"), href: "/belts" },
          { label: progress.discipline.name },
        ]}
      />
      {query.beltError ? (
        <FlashToast variant="error" message={query.beltError} />
      ) : null}

      <PageHeader
        icon={Award}
        title={progress.discipline.name}
        meta={
          <>
            <Badge variant="outline">
              {translate("discipline.beltsBadge", {
                count: progress.belts.length,
              })}
            </Badge>
            <Badge
              variant="secondary"
              className="bg-success/10 text-success-text text-xs"
            >
              {translate("discipline.eligibleMeta", {
                count: eligibleCount,
              })}
            </Badge>
            <Badge variant="outline" className="text-xs">
              {translate("discipline.activeMeta", {
                count: progress.rows.length,
              })}
            </Badge>
            {progress.discipline.isActive ? null : (
              <Badge
                variant="secondary"
                className="bg-muted text-muted-foreground"
              >
                {translate("discipline.inactive")}
              </Badge>
            )}
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link
                href={`/belts/${disciplineId}?tab=gradings`}
                aria-current={activeTab === "gradings" ? "page" : undefined}
              >
                <Award aria-hidden="true" className="size-4" />
                {translate("discipline.gradings")}
              </Link>
            </Button>
            {activeTab === "gradings" && canEdit ? (
              <NewGradingEventSheet
                disciplineId={disciplineId}
                disciplineName={progress.discipline.name}
                locations={locations.map((location) => ({
                  id: location.id,
                  name: location.name,
                }))}
                candidates={gradingCandidates}
              />
            ) : null}
          </>
        }
      />

      <div
        role="navigation"
        aria-label={translate("discipline.tabs.ariaLabel")}
        className="bg-card border-border/60 flex flex-wrap gap-2 rounded-xl border p-2 shadow-sm"
      >
        {tabs.map((tab) => (
          <Button
            key={tab.key}
            asChild
            size="sm"
            variant={tab.key === activeTab ? "default" : "ghost"}
          >
            <Link
              href={`/belts/${disciplineId}?tab=${tab.key}`}
              aria-current={tab.key === activeTab ? "page" : undefined}
            >
              {tab.label}
              <Badge
                variant="secondary"
                className={
                  tab.key === activeTab
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }
              >
                {tab.key === "progress"
                  ? `${eligibleCount}/${tab.count}`
                  : tab.count}
              </Badge>
            </Link>
          </Button>
        ))}
      </div>

      {activeTab === "ladder" ? (
        <div className="flex max-w-3xl flex-col gap-4">
          <InfoCallout tone="info">
            {translate("ladder.cumulativeRule")}
          </InfoCallout>
          <BeltLadderManager
            disciplineId={disciplineId}
            belts={belts}
            canEdit={canEdit}
          />
        </div>
      ) : null}

      {activeTab === "progress" ? (
        <ProgressTable
          disciplineId={disciplineId}
          belts={belts}
          rows={progress.rows}
          canEdit={canEdit}
          openEvents={openEvents}
        />
      ) : null}

      {activeTab === "gradings" ? (
        <SectionCard
          title={translateGradings("eventsTitle")}
          description={translateGradings("eventsDescription")}
        >
          {events.length === 0 ? (
            <EmptyState
              icon="belts"
              title={translateGradings("empty")}
              description=""
              compact
            />
          ) : (
            <TableFrame embedded>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{translateGradings("table.date")}</TableHead>
                    <TableHead>{translateGradings("table.name")}</TableHead>
                    <TableHead className="hidden md:table-cell">
                      {translateGradings("table.location")}
                    </TableHead>
                    <TableHead className="hidden sm:table-cell">
                      {translateGradings("table.promoted")}
                    </TableHead>
                    <TableHead>{translateGradings("table.status")}</TableHead>
                    <TableHead>
                      <span className="sr-only">
                        {translateGradings("table.open")}
                      </span>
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
                          {translateGradings(`status.${event.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button asChild size="sm" variant="outline">
                          <Link
                            href={`/belts/${disciplineId}/gradings/${event.id}`}
                          >
                            <ExternalLink
                              aria-hidden="true"
                              className="size-4"
                            />
                            {translateGradings("table.open")}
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
      ) : null}
    </div>
  );
}
