import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  Award,
  CalendarDays,
  Download,
  GraduationCap,
  Layers,
  Trash2,
  TrendingUp,
  Upload,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { StatCard } from "@/components/stat-card";
import { AddDisciplineButton } from "./add-discipline-button";
import { deleteDisciplineAction } from "@/lib/actions/belts";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { listDisciplines, getDisciplineProgress } from "@/lib/db/belts";
import {
  listGradingEvents,
  listUpcomingGradingEvents,
} from "@/lib/db/gradings";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Belts");
  return { title: translate("metaTitle") };
}

const CLOSE_TO_ELIGIBLE_MAX_REMAINING = 5;
const CLOSE_LIST_LIMIT = 8;
const ELIGIBLE_NAMES_LIMIT = 6;

type BeltsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

function utcMidnight(date: Date): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

export default async function BeltsPage({ searchParams }: BeltsPageProps) {
  const user = await requirePermission(PERMISSIONS.BELTS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.BELTS_EDIT);
  const canViewStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const canViewClasses = hasPermission(
    user.permissions,
    PERMISSIONS.CLASSES_VIEW,
  );
  const disciplines = await listDisciplines();
  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Belts");
  const translateGradings = await getTranslations("Belts.gradings");
  const formatter = await getFormatter();
  const today = utcMidnight(new Date());

  const [progressList, gradingLists, upcomingGradings] = await Promise.all([
    Promise.all(
      disciplines.map((discipline) => getDisciplineProgress(discipline.id)),
    ),
    Promise.all(
      disciplines.map((discipline) => listGradingEvents(discipline.id)),
    ),
    listUpcomingGradingEvents(5),
  ]);

  const progressByDiscipline = new Map(
    progressList.map((progress) => [progress.discipline?.id ?? "", progress]),
  );
  const gradingEventsByDiscipline = new Map(
    disciplines.map((discipline, index) => [
      discipline.id,
      gradingLists[index] ?? [],
    ]),
  );

  const uniqueStudents = new Set<string>();
  let eligibleTotal = 0;
  let upcomingGradingTotal = 0;
  let closedGradingTotal = 0;
  const closeToEligible: {
    disciplineId: string;
    disciplineName: string;
    studentId: string;
    name: string;
    currentBeltName: string | null;
    nextBeltName: string;
    trainingsTotal: number;
    requiredTrainings: number;
    remaining: number;
  }[] = [];

  for (const discipline of disciplines) {
    const progress = progressByDiscipline.get(discipline.id);
    const events = gradingEventsByDiscipline.get(discipline.id) ?? [];
    for (const row of progress?.rows ?? []) {
      uniqueStudents.add(row.studentId);
      if (row.isEligible) eligibleTotal += 1;
      if (
        row.nextBeltName &&
        row.requiredTrainings !== null &&
        !row.isEligible
      ) {
        const remaining = row.requiredTrainings - row.trainingsTotal;
        if (remaining > 0 && remaining <= CLOSE_TO_ELIGIBLE_MAX_REMAINING) {
          closeToEligible.push({
            disciplineId: discipline.id,
            disciplineName: discipline.name,
            studentId: row.studentId,
            name: row.name,
            currentBeltName: row.currentBeltName,
            nextBeltName: row.nextBeltName,
            trainingsTotal: row.trainingsTotal,
            requiredTrainings: row.requiredTrainings,
            remaining,
          });
        }
      }
    }
    for (const event of events) {
      if (event.status === "CLOSED") closedGradingTotal += 1;
      else if (event.date >= today) upcomingGradingTotal += 1;
    }
  }
  closeToEligible.sort(
    (a, b) =>
      a.remaining - b.remaining ||
      b.trainingsTotal - a.trainingsTotal ||
      a.name.localeCompare(b.name),
  );
  const visibleClose = closeToEligible.slice(0, CLOSE_LIST_LIMIT);

  const formatDate = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const activeDisciplineCount = disciplines.filter(
    (discipline) => discipline.isActive,
  ).length;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs segments={[{ label: translate("title") }]} />
      {query.disciplineError ? (
        <FlashToast variant="error" message={query.disciplineError} />
      ) : null}
      <PageHeader
        icon={Award}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            {canViewClasses ? (
              <Button asChild variant="outline">
                <Link href="/classes">
                  <GraduationCap aria-hidden="true" className="size-4" />
                  {translate("actions.viewCourses")}
                </Link>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <a href="/api/belts/export" download>
                <Download aria-hidden="true" className="size-4" />
                {translate("actions.exportCsv")}
              </a>
            </Button>
            {canEdit ? (
              <>
                <Button asChild variant="outline">
                  <Link href="/belts/import">
                    <Upload aria-hidden="true" className="size-4" />
                    {translate("actions.importHistory")}
                  </Link>
                </Button>
                <AddDisciplineButton />
              </>
            ) : null}
          </>
        }
      />

      {disciplines.length === 0 ? (
        <EmptyState
          icon="belts"
          title={translate("empty.title")}
          description={translate("empty.description")}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label={translate("overview.stats.disciplines")}
              value={disciplines.length}
              tone="accent"
              icon={<Layers aria-hidden="true" className="size-4" />}
              note={translate("overview.stats.disciplinesNote", {
                names: disciplines
                  .map((discipline) => discipline.name)
                  .join(" · "),
              })}
            />
            <StatCard
              label={translate("overview.stats.students")}
              value={uniqueStudents.size}
              icon={<Users aria-hidden="true" className="size-4" />}
              note={translate("overview.stats.studentsNote", {
                active: activeDisciplineCount,
              })}
            />
            <StatCard
              label={translate("overview.stats.gradings")}
              value={upcomingGradingTotal}
              tone="info"
              icon={<CalendarDays aria-hidden="true" className="size-4" />}
              note={translate("overview.stats.gradingsNote", {
                closed: closedGradingTotal,
              })}
            />
            <StatCard
              label={translate("overview.stats.eligible")}
              value={eligibleTotal}
              tone="success"
              icon={<TrendingUp aria-hidden="true" className="size-4" />}
              note={translate("overview.stats.eligibleNote", {
                close: closeToEligible.length,
              })}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
              {disciplines.map((discipline) => {
                const progress = progressByDiscipline.get(discipline.id);
                const belts = progress?.belts ?? [];
                const rows = progress?.rows ?? [];
                const eligibleCount = rows.filter(
                  (row) => row.isEligible,
                ).length;
                const events =
                  gradingEventsByDiscipline.get(discipline.id) ?? [];
                const nextGrading = [...events]
                  .filter(
                    (event) => event.status === "OPEN" && event.date >= today,
                  )
                  .sort((a, b) => a.date.getTime() - b.date.getTime())[0];
                const chainNames = belts.map((belt) => belt.name).join(" → ");
                const chainLabel =
                  belts.length > 0
                    ? belts.length === 1
                      ? belts[0]!.name
                      : `${belts[0]!.name} → ${belts[belts.length - 1]!.name}`
                    : translate("overview.noBelts");

                return (
                  <SectionCard
                    key={discipline.id}
                    className="h-full"
                    header={
                      <div className="border-border/60 flex flex-wrap items-start justify-between gap-2 border-b px-6 py-4">
                        <h2 className="min-w-0 truncate text-base font-semibold">
                          <Link
                            href={`/belts/${discipline.id}`}
                            className="focus-visible:ring-ring/50 rounded-sm hover:underline focus-visible:ring-2 focus-visible:outline-none"
                            dir="auto"
                          >
                            {discipline.name}
                          </Link>
                        </h2>
                        <div className="flex shrink-0 items-center gap-1">
                          <Badge variant="outline" className="shrink-0 text-xs">
                            {translate("card.beltCount", {
                              count: belts.length,
                            })}
                          </Badge>
                          {discipline.isActive ? null : (
                            <Badge variant="outline" className="shrink-0">
                              {translate("card.inactive")}
                            </Badge>
                          )}
                          {canEdit && discipline._count.courses === 0 ? (
                            <form
                              id={`delete-discipline-${discipline.id}`}
                              action={deleteDisciplineAction}
                            >
                              <input
                                type="hidden"
                                name="disciplineId"
                                value={discipline.id}
                              />
                              <ConfirmDialog
                                title={translate("delete.title", {
                                  name: discipline.name,
                                })}
                                description={translate("delete.description")}
                                confirmLabel={translate("delete.confirm")}
                                formId={`delete-discipline-${discipline.id}`}
                              >
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="ghost"
                                  className="text-destructive-text"
                                  aria-label={`${translate("delete.confirm")} ${discipline.name}`}
                                >
                                  <Trash2
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                </Button>
                              </ConfirmDialog>
                            </form>
                          ) : null}
                        </div>
                      </div>
                    }
                  >
                    <div className="flex flex-col gap-4">
                      <div className="flex flex-col gap-2">
                        <div
                          className="flex flex-wrap items-center gap-1.5"
                          role="img"
                          aria-label={translate("overview.beltChainAria", {
                            names: chainNames || translate("overview.noBelts"),
                          })}
                        >
                          {belts.map((belt) => (
                            <span
                              key={belt.id}
                              title={belt.name}
                              className="border-border size-5 rounded-full border shadow-sm"
                              style={{ backgroundColor: belt.colorHex }}
                            />
                          ))}
                        </div>
                        <span
                          className="text-muted-foreground text-xs"
                          dir="auto"
                        >
                          {chainLabel}
                        </span>
                      </div>
                      <dl className="grid grid-cols-2 gap-3 text-sm">
                        <div>
                          <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                            {translate("overview.studentsLabel")}
                          </dt>
                          <dd className="font-semibold tabular-nums">
                            {rows.length}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                            {translate("overview.eligibleLabel")}
                          </dt>
                          <dd className="font-semibold tabular-nums">
                            {eligibleCount}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                            {translate("overview.nextGradingLabel")}
                          </dt>
                          <dd className="text-sm">
                            {nextGrading ? (
                              <span className="tabular-nums">
                                {formatDate(nextGrading.date)}
                                {nextGrading.locationName
                                  ? ` · ${nextGrading.locationName}`
                                  : ""}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">
                                {translate("overview.noGrading")}
                              </span>
                            )}
                          </dd>
                        </div>
                      </dl>
                      <div className="mt-auto flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/belts/${discipline.id}?tab=ladder`}>
                            <Layers aria-hidden="true" className="size-4" />
                            {translate("overview.links.ladder")}
                          </Link>
                        </Button>
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/belts/${discipline.id}?tab=progress`}>
                            <TrendingUp aria-hidden="true" className="size-4" />
                            {translate("overview.links.progress")}
                          </Link>
                        </Button>
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/belts/${discipline.id}?tab=gradings`}>
                            <CalendarDays
                              aria-hidden="true"
                              className="size-4"
                            />
                            {translate("overview.links.gradings")}
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </SectionCard>
                );
              })}
            </div>

            <aside className="flex min-w-0 flex-col gap-4">
              <SectionCard
                title={translate("overview.upcomingTitle")}
                description={translate("overview.upcomingDescription")}
              >
                {upcomingGradings.length === 0 ? (
                  <EmptyState
                    icon="belts"
                    title={translate("overview.upcomingEmpty")}
                    description=""
                    compact
                  />
                ) : (
                  <div className="flex flex-col gap-2">
                    {upcomingGradings.map((event) => {
                      return (
                        <div
                          key={event.id}
                          className="border-border/60 flex flex-col gap-2 rounded-lg border p-3 text-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-medium" dir="auto">
                                {event.name}
                              </p>
                              <p
                                className="text-muted-foreground text-xs"
                                dir="auto"
                              >
                                {event.disciplineName} ·{" "}
                                {formatDate(event.date)}
                                {event.locationName
                                  ? ` · ${event.locationName}`
                                  : ""}
                              </p>
                            </div>
                            <Badge
                              variant="secondary"
                              className="bg-info/10 text-info-text shrink-0 text-xs"
                            >
                              {translateGradings(`status.${event.status}`)}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-muted-foreground text-xs tabular-nums">
                              {translate("overview.candidates", {
                                count: event.studentCount,
                              })}
                              {" · "}
                              {translate("overview.pending", {
                                count: event.pendingCount,
                              })}
                            </span>
                            <Button asChild size="sm" variant="outline">
                              <Link
                                href={`/belts/${event.disciplineId}/gradings/${event.id}`}
                              >
                                <Award aria-hidden="true" className="size-4" />
                                {translate("overview.openEvent")}
                              </Link>
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </SectionCard>

              <SectionCard
                title={translate("overview.eligibilityTitle")}
                description={translate("overview.eligibilityDescription")}
              >
                <div className="flex flex-col gap-4">
                  {disciplines.map((discipline) => {
                    const progress = progressByDiscipline.get(discipline.id);
                    const rows = progress?.rows ?? [];
                    const eligibleRows = rows.filter((row) => row.isEligible);
                    const closeRows = visibleClose.filter(
                      (row) => row.disciplineId === discipline.id,
                    );
                    if (eligibleRows.length === 0 && closeRows.length === 0) {
                      return null;
                    }
                    return (
                      <div key={discipline.id} className="flex flex-col gap-2">
                        <p className="text-sm font-medium" dir="auto">
                          {discipline.name}
                        </p>
                        {eligibleRows.length > 0 ? (
                          <div className="text-xs">
                            <p className="text-muted-foreground font-subtext tracking-label mb-1 font-bold uppercase">
                              {translate("overview.eligibleForNext")}
                            </p>
                            <p className="flex flex-wrap gap-x-2 gap-y-1">
                              {eligibleRows
                                .slice(0, ELIGIBLE_NAMES_LIMIT)
                                .map((row) =>
                                  canViewStudents ? (
                                    <UiLink
                                      key={row.studentId}
                                      href={`/students/${row.studentId}`}
                                      dir="auto"
                                    >
                                      {row.name}
                                    </UiLink>
                                  ) : (
                                    <span key={row.studentId} dir="auto">
                                      {row.name}
                                    </span>
                                  ),
                                )}
                              {eligibleRows.length > ELIGIBLE_NAMES_LIMIT ? (
                                <span className="text-muted-foreground">
                                  {translate("overview.moreNames", {
                                    count:
                                      eligibleRows.length -
                                      ELIGIBLE_NAMES_LIMIT,
                                  })}
                                </span>
                              ) : null}
                            </p>
                          </div>
                        ) : null}
                        {closeRows.length > 0 ? (
                          <div className="flex flex-col gap-1.5">
                            <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                              {translate("overview.closeToEligible")}
                            </p>
                            <ul className="flex flex-col gap-1.5 text-xs">
                              {closeRows.map((row) => (
                                <li
                                  key={row.studentId}
                                  className="flex flex-wrap items-center justify-between gap-2"
                                >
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
                                  <span className="text-muted-foreground tabular-nums">
                                    {translate("overview.trainingsProgress", {
                                      current: row.trainingsTotal,
                                      required: row.requiredTrainings,
                                    })}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        {eligibleRows.length === 0 &&
                        closeRows.length === 0 ? null : (
                          <Link
                            href={`/belts/${discipline.id}?tab=progress`}
                            className="text-primary-text text-xs hover:underline"
                          >
                            {translate("overview.viewProgress")}
                          </Link>
                        )}
                      </div>
                    );
                  })}
                  {eligibleTotal === 0 && closeToEligible.length === 0 ? (
                    <EmptyState
                      icon="belts"
                      title={translate("overview.eligibilityEmpty")}
                      description=""
                      compact
                    />
                  ) : null}
                </div>
              </SectionCard>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
