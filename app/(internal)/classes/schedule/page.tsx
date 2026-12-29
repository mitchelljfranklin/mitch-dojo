import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  Plus,
  TriangleAlert,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { SectionCard } from "@/components/section-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { normalizeSearchParams, parseIdParam } from "@/lib/query-params";
import {
  calendarDateUtcStart,
  localCalendarDateIso,
} from "@/lib/calendar-date";
import {
  addWeeks,
  cancelledSessionKey,
  findTrainerConflictIds,
  getWeekDays,
  parseWeekStart,
  startOfWeekMonday,
  weekIso,
} from "@/lib/schedule-week";
import {
  ensureUpcomingSessions,
  getScheduleFilterOptions,
  getWeeklySchedule,
  listWeekCancelledSessions,
  type WeeklyScheduleSlot,
} from "@/lib/db/sessions";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Classes.schedule");
  return { title: translate("metaTitle") };
}

type SchedulePageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

function formatTime(
  time: string,
  formatter: Awaited<ReturnType<typeof getFormatter>>,
): string {
  const [hours, minutes] = time.split(":").map(Number);
  return formatter.dateTime(
    new Date(Date.UTC(2000, 0, 1, hours ?? 0, minutes ?? 0)),
    { hour: "numeric", minute: "2-digit", timeZone: "UTC" },
  );
}

type DayItem = {
  slot: WeeklyScheduleSlot;
  cancelled: boolean;
  cancelledByBreakName: string | null;
};

export default async function SchedulePage({
  searchParams,
}: SchedulePageProps) {
  const user = await requirePermission(PERMISSIONS.CLASSES_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.CLASSES_EDIT);
  const canViewAttendance = hasPermission(
    user.permissions,
    PERMISSIONS.ATTENDANCE_VIEW,
  );
  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Classes.schedule");
  const translateClasses = await getTranslations("Classes");
  const formatter = await getFormatter();
  const now = new Date();

  // Generate upcoming sessions on view too (idempotent) so the schedule and
  // check-in always have concrete rows to attach to. The scheduler also runs
  // this every tick, so a dojo that never opens a course page still gets them.
  await ensureUpcomingSessions();

  const options = await getScheduleFilterOptions();
  const requestedLocation = parseIdParam(query.location);
  const locationId =
    requestedLocation &&
    options.locations.some((location) => location.id === requestedLocation)
      ? requestedLocation
      : undefined;
  const requestedTrainer = parseIdParam(query.trainer);
  const trainerId =
    requestedTrainer &&
    options.trainers.some((trainer) => trainer.id === requestedTrainer)
      ? requestedTrainer
      : undefined;
  const requestedDiscipline = parseIdParam(query.discipline);
  const disciplineId =
    requestedDiscipline &&
    options.disciplines.some(
      (discipline) => discipline.id === requestedDiscipline,
    )
      ? requestedDiscipline
      : undefined;

  const todayWeekStart = startOfWeekMonday(
    calendarDateUtcStart(localCalendarDateIso(now)),
  );
  const weekStart = parseWeekStart(query.week, now);
  const selectedWeekIso = weekIso(weekStart);
  const isCurrentWeek = selectedWeekIso === weekIso(todayWeekStart);
  const todayIso = localCalendarDateIso(now);
  const weekDays = getWeekDays(weekStart);

  const [slots, cancelledSessions] = await Promise.all([
    getWeeklySchedule({ locationId, trainerId, disciplineId }),
    listWeekCancelledSessions(weekStart),
  ]);

  const conflictIds = findTrainerConflictIds(slots);
  const cancellationMap = new Map(
    cancelledSessions.map((session) => [
      cancelledSessionKey(session.courseId, session.date, session.startTime),
      session,
    ]),
  );

  const itemsByWeekday = new Map<number, DayItem[]>();
  for (const slot of slots) {
    const list = itemsByWeekday.get(slot.weekday) ?? [];
    list.push({
      slot,
      cancelled: false,
      cancelledByBreakName: null,
    });
    itemsByWeekday.set(slot.weekday, list);
  }

  let cancelledCount = 0;
  let trialBookableCount = 0;
  for (const day of weekDays) {
    const items = itemsByWeekday.get(day.weekday) ?? [];
    for (const item of items) {
      const cancellation = cancellationMap.get(
        cancelledSessionKey(item.slot.courseId, day.date, item.slot.startTime),
      );
      if (cancellation) {
        item.cancelled = true;
        item.cancelledByBreakName = cancellation.cancelledByBreakName;
        cancelledCount += 1;
      } else if (item.slot.trialBookable) {
        trialBookableCount += 1;
      }
    }
    items.sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime));
    itemsByWeekday.set(day.weekday, items);
  }

  const filtersActive = Boolean(locationId || trainerId || disciplineId);
  const buildHref = (changes: {
    week?: string;
    locationId?: string | null;
    trainerId?: string | null;
    disciplineId?: string | null;
  }) => {
    const params = new URLSearchParams();
    const nextWeek = changes.week ?? selectedWeekIso;
    if (nextWeek !== weekIso(todayWeekStart)) params.set("week", nextWeek);
    const nextLocation =
      changes.locationId === null
        ? undefined
        : (changes.locationId ?? locationId);
    const nextTrainer =
      changes.trainerId === null ? undefined : (changes.trainerId ?? trainerId);
    const nextDiscipline =
      changes.disciplineId === null
        ? undefined
        : (changes.disciplineId ?? disciplineId);
    if (nextLocation) params.set("location", nextLocation);
    if (nextTrainer) params.set("trainer", nextTrainer);
    if (nextDiscipline) params.set("discipline", nextDiscipline);
    const search = params.toString();
    return search ? `/classes/schedule?${search}` : "/classes/schedule";
  };
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
  const formatWeekDate = (date: Date) =>
    formatter.dateTime(date, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const weekLabel = `${formatWeekDate(weekStart)} – ${formatWeekDate(weekEnd)}`;
  const weekdayLabel = (weekday: number) =>
    translateClasses(`weekdays.${weekday}`);

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateClasses("title"), href: "/classes" },
          { label: translate("title") },
        ]}
      />
      <PageHeader
        icon={CalendarDays}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            {canEdit ? (
              <Button asChild>
                <Link href="/classes/new">
                  <Plus aria-hidden="true" className="size-4" />
                  {translateClasses("actions.new")}
                </Link>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href="/classes">
                <GraduationCap aria-hidden="true" className="size-4" />
                {translateClasses("actions.viewCourses")}
              </Link>
            </Button>
          </>
        }
      />

      <form>
        <input type="hidden" name="week" value={selectedWeekIso} />
        <FilterBar
          trailing={
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label={translate("weekNavigator")}
            >
              <Button asChild size="sm" variant="outline">
                <Link
                  href={buildHref({
                    week: weekIso(addWeeks(weekStart, -1)),
                  })}
                  aria-label={translate("previousWeek")}
                >
                  <ChevronLeft
                    aria-hidden="true"
                    className="size-4 rtl:rotate-180"
                  />
                  {translate("previous")}
                </Link>
              </Button>
              <Button
                asChild
                size="sm"
                variant={isCurrentWeek ? "default" : "outline"}
              >
                <Link
                  href={buildHref({ week: weekIso(todayWeekStart) })}
                  aria-current={isCurrentWeek ? "date" : undefined}
                >
                  {translate("today")}
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link
                  href={buildHref({ week: weekIso(addWeeks(weekStart, 1)) })}
                  aria-label={translate("nextWeek")}
                >
                  {translate("next")}
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 rtl:rotate-180"
                  />
                </Link>
              </Button>
            </div>
          }
        >
          <FilterField
            label={translateClasses("form.location")}
            htmlFor="schedule-location"
          >
            <AutoSubmitSelect
              name="location"
              id="schedule-location"
              defaultValue={locationId ?? "ALL"}
              className="w-44"
              options={[
                { value: "ALL", label: translate("filters.allLocations") },
                ...options.locations.map((location) => ({
                  value: location.id,
                  label: location.name,
                })),
              ]}
            />
          </FilterField>
          <FilterField
            label={translateClasses("form.trainer")}
            htmlFor="schedule-trainer"
          >
            <AutoSubmitSelect
              name="trainer"
              id="schedule-trainer"
              defaultValue={trainerId ?? "ALL"}
              className="w-44"
              options={[
                { value: "ALL", label: translate("filters.allTrainers") },
                ...options.trainers.map((trainer) => ({
                  value: trainer.id,
                  label: trainer.name,
                })),
              ]}
            />
          </FilterField>
          <FilterField
            label={translateClasses("form.discipline")}
            htmlFor="schedule-discipline"
          >
            <AutoSubmitSelect
              name="discipline"
              id="schedule-discipline"
              defaultValue={disciplineId ?? "ALL"}
              className="w-44"
              options={[
                {
                  value: "ALL",
                  label: translate("filters.allDisciplines"),
                },
                ...options.disciplines.map((discipline) => ({
                  value: discipline.id,
                  label: discipline.name,
                })),
              ]}
            />
          </FilterField>
        </FilterBar>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium" dir="auto">
            {weekLabel}
          </p>
          {isCurrentWeek ? (
            <Badge
              variant="secondary"
              className="bg-info/10 text-info-text mt-1 text-xs"
            >
              {translate("thisWeek")}
            </Badge>
          ) : null}
        </div>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
          <span>{translate("summaryClasses", { count: slots.length })}</span>
          <span>
            {translate("summaryTrialBookable", { count: trialBookableCount })}
          </span>
          {cancelledCount > 0 ? (
            <span>
              {translate("summaryCancelled", { count: cancelledCount })}
            </span>
          ) : null}
          {conflictIds.size > 0 ? (
            <span className="text-warning-text inline-flex items-center gap-1">
              <TriangleAlert aria-hidden="true" className="size-3.5" />
              {translate("summaryConflicts", { count: conflictIds.size })}
            </span>
          ) : null}
        </div>
      </div>

      {slots.length === 0 ? (
        filtersActive ? (
          <EmptyState
            icon="classes"
            title={translate("emptyFilteredTitle")}
            description={translate("emptyFilteredDescription")}
            action={
              <Button asChild variant="outline">
                <Link
                  href="/classes/schedule"
                  aria-label={translate("clearFilters")}
                >
                  {translate("clearFilters")}
                </Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon="classes"
            title={translate("emptyTitle")}
            description={translate("emptyDescription")}
            action={
              canEdit ? (
                <Button asChild>
                  <Link href="/classes/new">
                    <Plus aria-hidden="true" className="size-4" />
                    {translateClasses("actions.new")}
                  </Link>
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {weekDays.map((day) => {
            const dayItems = itemsByWeekday.get(day.weekday) ?? [];
            const isToday = day.isoDate === todayIso;
            const dayDate = formatter.dateTime(day.date, {
              day: "numeric",
              month: "short",
              timeZone: "UTC",
            });
            const addClassHref = `/classes/new?weekday=${day.weekday}${
              locationId ? `&locationId=${locationId}` : ""
            }`;
            return (
              <SectionCard
                key={day.isoDate}
                className={cn(
                  "flex h-full flex-col",
                  isToday && "border-primary/50 ring-primary/20 ring-2",
                )}
                title={weekdayLabel(day.weekday)}
                description={
                  <>
                    {dayDate} ·{" "}
                    {isToday
                      ? translate("today")
                      : dayItems.length === 0
                        ? translate("noClasses")
                        : translate("classCount", { count: dayItems.length })}
                    {isToday && dayItems.length > 0
                      ? ` · ${translate("classCount", { count: dayItems.length })}`
                      : ""}
                  </>
                }
                actions={
                  isToday ? (
                    <Badge
                      variant="secondary"
                      className="bg-primary/10 text-primary-text text-xs"
                    >
                      {translate("today")}
                    </Badge>
                  ) : undefined
                }
              >
                {dayItems.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 py-4 text-center">
                    <p className="text-muted-foreground text-sm">
                      {translate("noClasses")}
                    </p>
                    {canEdit ? (
                      <Link
                        href={addClassHref}
                        className="border-muted-foreground/40 text-muted-foreground hover:border-primary hover:text-primary-text focus-visible:ring-ring/50 inline-flex items-center gap-1.5 rounded-lg border border-dashed px-3 py-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <Plus aria-hidden="true" className="size-3.5" />
                        {translate("addClassHere")}
                      </Link>
                    ) : null}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {dayItems.map(
                      ({ slot, cancelled, cancelledByBreakName }) => {
                        const isConflict = conflictIds.has(slot.id);
                        return (
                          <div
                            key={`${slot.id}-${day.isoDate}`}
                            className={cn(
                              "hover:bg-accent/40 focus-within:ring-ring/50 rounded-lg border p-3 transition-colors",
                              !slot.isActive && "opacity-60",
                              cancelled && "bg-muted/40",
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-xs font-medium">
                                {formatTime(slot.startTime, formatter)}–
                                {formatTime(slot.endTime, formatter)}
                              </span>
                              <span className="flex flex-wrap items-center gap-1">
                                {cancelled ? (
                                  <Badge
                                    variant="secondary"
                                    className="bg-muted text-muted-foreground text-xs"
                                  >
                                    {translate("cancelled")}
                                  </Badge>
                                ) : null}
                                {isConflict ? (
                                  <Badge
                                    variant="secondary"
                                    className="bg-warning/10 text-warning-text text-xs"
                                  >
                                    <TriangleAlert
                                      aria-hidden="true"
                                      className="size-3"
                                    />
                                    {translate("trainerConflict")}
                                  </Badge>
                                ) : null}
                                {slot.isActive ? null : (
                                  <Badge variant="outline" className="text-xs">
                                    {translate("inactive")}
                                  </Badge>
                                )}
                              </span>
                            </div>
                            <Link
                              href={`/classes/${slot.courseId}`}
                              className="mt-1 block truncate text-sm font-medium hover:underline"
                              dir="auto"
                            >
                              {slot.courseName}
                            </Link>
                            <p
                              className="text-muted-foreground truncate text-xs"
                              dir="auto"
                            >
                              {[
                                slot.locationName,
                                slot.trainerName,
                                slot.disciplineName,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-1">
                              <Badge variant="outline" className="text-xs">
                                {slot.trialBookable
                                  ? translate("trialBookable")
                                  : translate("notTrialBookable")}
                              </Badge>
                              <Badge variant="outline" className="text-xs">
                                {slot.capacity !== null
                                  ? translate("capacityValue", {
                                      count: slot.capacity,
                                    })
                                  : translate("capacityUnlimited")}
                              </Badge>
                            </div>
                            {cancelled ? (
                              <p
                                className="text-destructive-text mt-1 text-xs"
                                dir="auto"
                              >
                                {cancelledByBreakName
                                  ? translate("cancelledByBreak", {
                                      name: cancelledByBreakName,
                                    })
                                  : translate("cancelledManually")}
                              </p>
                            ) : null}
                            {isConflict ? (
                              <p className="text-warning-text mt-1 text-xs">
                                {translate("trainerConflictHint")}
                              </p>
                            ) : null}
                          </div>
                        );
                      },
                    )}
                  </div>
                )}
              </SectionCard>
            );
          })}
        </div>
      )}

      {slots.length > 0 ? (
        <SectionCard
          title={translate("actionsTitle")}
          description={translate("actionsHint")}
        >
          <div className="flex flex-wrap items-center gap-2">
            {canEdit ? (
              <Button asChild size="sm">
                <Link href="/classes/new">
                  <Plus aria-hidden="true" className="size-4" />
                  {translateClasses("actions.new")}
                </Link>
              </Button>
            ) : null}
            <Button asChild size="sm" variant="outline">
              <Link href="/classes">
                <GraduationCap aria-hidden="true" className="size-4" />
                {translateClasses("actions.viewCourses")}
              </Link>
            </Button>
            {canViewAttendance ? (
              <Button asChild size="sm" variant="outline">
                <Link href="/attendance">
                  <ClipboardCheck aria-hidden="true" className="size-4" />
                  {translate("viewAttendance")}
                </Link>
              </Button>
            ) : null}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}
