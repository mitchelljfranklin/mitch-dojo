import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  CalendarDays,
  ClipboardCheck,
  ExternalLink,
  GraduationCap,
  Pencil,
  Plus,
  RotateCcw,
  Upload,
} from "lucide-react";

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
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { PageHeader } from "@/components/page-header";
import { FilterField } from "@/components/filter-bar";
import { FilterSearchBar } from "@/components/filter-search-bar";
import { UrlListPager } from "@/components/url-list-pager";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { SectionCard } from "@/components/section-card";
import { TableFrame } from "@/components/data-table-shell";
import { ViewToggle } from "@/components/view-toggle";
import { FlashToast } from "@/components/flash-toast";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  buildPageHref,
  getTotalPages,
  normalizeSearchParams,
  parseIdParam,
  parsePageParam,
} from "@/lib/query-params";
import {
  CLASSES_VIEW_COOKIE,
  parseClassesListView,
} from "@/lib/view-preference";
import {
  listCourses,
  type CourseListResult,
  type CourseSort,
} from "@/lib/db/courses";
import { listAssignableLocations } from "@/lib/db/locations";
import { listTrainers } from "@/lib/db/trainers";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Classes");
  return { title: translate("metaTitle") };
}

const SORT_LABEL_KEYS: Record<CourseSort, string> = {
  name: "name",
  location: "location",
  newest: "newest",
};

type ClassesPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

type CourseRow = CourseListResult["courses"][number];

function formatTime(
  value: string,
  formatter: Awaited<ReturnType<typeof getFormatter>>,
): string {
  const [hours, minutes] = value.split(":").map(Number);
  return formatter.dateTime(
    new Date(Date.UTC(2000, 0, 1, hours ?? 0, minutes ?? 0)),
    { hour: "numeric", minute: "2-digit", timeZone: "UTC" },
  );
}

export default async function ClassesPage({ searchParams }: ClassesPageProps) {
  const user = await requirePermission(PERMISSIONS.CLASSES_VIEW);
  const translate = await getTranslations("Classes");
  const formatter = await getFormatter();
  const canEdit = hasPermission(user.permissions, PERMISSIONS.CLASSES_EDIT);
  const canImportAttendance = hasPermission(
    user.permissions,
    PERMISSIONS.ATTENDANCE_MARK,
  );
  const canMarkAttendance =
    hasPermission(user.permissions, PERMISSIONS.ATTENDANCE_VIEW) &&
    hasPermission(user.permissions, PERMISSIONS.ATTENDANCE_MARK);

  const query = normalizeSearchParams(await searchParams);
  const cookieStore = await cookies();
  const view = parseClassesListView(
    cookieStore.get(CLASSES_VIEW_COOKIE)?.value,
  );
  const sort: CourseSort =
    query.sort === "location" || query.sort === "newest" ? query.sort : "name";
  const page = parsePageParam(query.page);
  const [locations, trainers] = await Promise.all([
    listAssignableLocations(),
    listTrainers(),
  ]);
  const requestedLocationId = parseIdParam(query.locationId);
  const requestedTrainerId = parseIdParam(query.trainerId);
  const locationId = locations.some(
    (location) => location.id === requestedLocationId,
  )
    ? requestedLocationId
    : undefined;
  const trainerId = trainers.some(
    (trainer) => trainer.id === requestedTrainerId,
  )
    ? requestedTrainerId
    : undefined;
  const { courses, totalCount, pageSize } = await listCourses({
    query: query.query,
    locationId,
    trainerId,
    sort,
    page,
  });
  const totalPages = getTotalPages(totalCount, pageSize);
  if (page > totalPages) {
    redirect(buildPageHref("/classes", query, totalPages));
  }
  const hasFilters =
    Boolean(query.query) || Boolean(locationId) || Boolean(trainerId);

  const cadenceLabel = (course: CourseRow) => {
    if (course.schedule.length === 0) {
      return translate("card.noCadence");
    }
    return course.schedule
      .map(
        (slot) =>
          `${translate(`weekdays.${slot.weekday}`)} ${formatTime(slot.startTime, formatter)}`,
      )
      .join(" · ");
  };
  const nextSessionLabel = (course: CourseRow) => {
    if (!course.nextSession) return translate("card.noUpcomingSession");
    const date = formatter.dateTime(course.nextSession.date, {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    return `${date} · ${formatTime(course.nextSession.startTime, formatter)}`;
  };

  const quickActions = (course: CourseRow) => (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild size="sm" variant="outline">
        <Link href={`/classes/${course.id}`}>
          <ExternalLink aria-hidden="true" className="size-4" />
          {translate("card.openSessions")}
        </Link>
      </Button>
      {canEdit ? (
        <Button asChild size="sm" variant="outline">
          <Link href={`/classes/${course.id}/edit`}>
            <Pencil aria-hidden="true" className="size-4" />
            {translate("card.edit")}
          </Link>
        </Button>
      ) : null}
      {canMarkAttendance ? (
        <Button asChild size="sm" variant="outline">
          <Link href={`/attendance?courseId=${course.id}`}>
            <ClipboardCheck aria-hidden="true" className="size-4" />
            {translate("card.markAttendance")}
          </Link>
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {query.courseError ? (
        <FlashToast variant="error" message={query.courseError} />
      ) : null}
      <PageHeader
        icon={GraduationCap}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/classes/schedule">
                <CalendarDays aria-hidden="true" className="size-4" />
                {translate("actions.schedule")}
              </Link>
            </Button>
            {canImportAttendance ? (
              <Button asChild variant="outline">
                <Link href="/attendance/import">
                  <Upload aria-hidden="true" className="size-4" />
                  {translate("actions.importAttendance")}
                </Link>
              </Button>
            ) : null}
            {canEdit ? (
              <Button asChild>
                <Link href="/classes/new">
                  <Plus aria-hidden="true" className="size-4" />
                  {translate("actions.new")}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <form>
        <FilterSearchBar
          buttonLabel={translate("filters.filter")}
          search={
            <FilterField label={translate("filters.search")} htmlFor="query">
              <Input
                id="query"
                name="query"
                placeholder={translate("filters.searchPlaceholder")}
                defaultValue={query.query ?? ""}
                className="w-48"
              />
            </FilterField>
          }
          trailing={
            <>
              <FilterField
                label={translate("filters.location")}
                htmlFor="locationId"
              >
                <AutoSubmitSelect
                  name="locationId"
                  defaultValue={locationId ?? ""}
                  emptyOptionLabel={translate("filters.allLocations")}
                  id="locationId"
                  className="w-44"
                  ariaLabel={translate("filters.locationAria")}
                  options={locations.map((location) => ({
                    value: location.id,
                    label: location.name,
                  }))}
                />
              </FilterField>
              <FilterField
                label={translate("filters.trainer")}
                htmlFor="trainerId"
              >
                <AutoSubmitSelect
                  name="trainerId"
                  defaultValue={trainerId ?? ""}
                  emptyOptionLabel={translate("filters.anyTrainer")}
                  id="trainerId"
                  className="w-44"
                  ariaLabel={translate("filters.trainerAria")}
                  options={trainers.map((trainer) => ({
                    value: trainer.id,
                    label: trainer.name,
                  }))}
                />
              </FilterField>
              <FilterField label={translate("filters.sort")} htmlFor="sort">
                <AutoSubmitSelect
                  name="sort"
                  defaultValue={sort}
                  id="sort"
                  className="w-44"
                  ariaLabel={translate("filters.sortAria")}
                  options={(Object.keys(SORT_LABEL_KEYS) as CourseSort[]).map(
                    (value) => ({
                      value,
                      label: translate(`sort.${SORT_LABEL_KEYS[value]}`),
                    }),
                  )}
                />
              </FilterField>
              {hasFilters ? (
                <Button asChild variant="ghost" size="sm">
                  <Link href="/classes">
                    <RotateCcw aria-hidden="true" className="size-4" />
                    {translate("filters.clear")}
                  </Link>
                </Button>
              ) : null}
              <ViewToggle
                value={view}
                cookieName={CLASSES_VIEW_COOKIE}
                ariaLabel={translate("filters.viewAria")}
              />
              <UrlListPager
                page={page}
                totalPages={Math.max(1, Math.ceil(totalCount / pageSize))}
              />
            </>
          }
        />
      </form>

      {courses.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon="classes"
            title={translate("empty.filtered")}
            description=""
            compact
          />
        ) : (
          <EmptyState
            icon="classes"
            title={translate("empty.title")}
            description={
              canEdit ? translate("empty.create") : translate("empty.readOnly")
            }
            action={
              canEdit ? (
                <Button asChild>
                  <Link href="/classes/new">
                    <Plus aria-hidden="true" className="size-4" />
                    {translate("actions.new")}
                  </Link>
                </Button>
              ) : undefined
            }
          />
        )
      ) : view === "rows" ? (
        <SectionCard flush>
          <TableFrame embedded>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{translate("table.class")}</TableHead>
                  <TableHead>{translate("table.discipline")}</TableHead>
                  <TableHead>{translate("table.schedule")}</TableHead>
                  <TableHead>{translate("table.nextSession")}</TableHead>
                  <TableHead className="text-end">
                    {translate("table.roster")}
                  </TableHead>
                  <TableHead>
                    <span className="sr-only">
                      {translate("table.actions")}
                    </span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {courses.map((course) => (
                  <TableRow key={course.id}>
                    <TableCell>
                      <div className="flex min-w-0 flex-col gap-1">
                        <Link
                          href={`/classes/${course.id}`}
                          className="font-medium hover:underline"
                          dir="auto"
                        >
                          {course.name}
                        </Link>
                        <span
                          className="text-muted-foreground text-xs"
                          dir="auto"
                        >
                          {[
                            course.locationName,
                            course.trainerName,
                            course.isActive ? null : translate("card.inactive"),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {course.trialBookableSlotCount > 0 ? (
                            <Badge
                              variant="secondary"
                              className="bg-info/10 text-info-text text-xs"
                            >
                              {translate("card.trialBookable", {
                                count: course.trialBookableSlotCount,
                                total: course.weeklySlotCount,
                              })}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs">
                              {translate("card.notTrialBookable")}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell dir="auto">{course.disciplineName}</TableCell>
                    <TableCell>
                      <span
                        className="text-muted-foreground text-xs"
                        dir="auto"
                      >
                        {cadenceLabel(course)}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {nextSessionLabel(course)}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {translate("card.eligibleRoster", {
                        count: course.eligibleRosterCount,
                      })}
                    </TableCell>
                    <TableCell>{quickActions(course)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        </SectionCard>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <SectionCard
              key={course.id}
              className="flex h-full flex-col"
              header={
                <div className="border-border/60 flex flex-wrap items-center justify-between gap-2 border-b px-6 py-4">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold">
                      <Link
                        href={`/classes/${course.id}`}
                        className="hover:underline"
                        dir="auto"
                      >
                        {course.name}
                      </Link>
                    </h2>
                    <p
                      className="text-muted-foreground mt-0.5 text-sm"
                      dir="auto"
                    >
                      {course.locationName}
                      {course.trainerName ? ` · ${course.trainerName}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {course.isActive ? null : (
                      <Badge variant="outline" className="shrink-0">
                        {translate("card.inactive")}
                      </Badge>
                    )}
                    {course.trialBookableSlotCount > 0 ? (
                      <Badge
                        variant="secondary"
                        className="bg-info/10 text-info-text shrink-0 text-xs"
                      >
                        {translate("card.trialBookable", {
                          count: course.trialBookableSlotCount,
                          total: course.weeklySlotCount,
                        })}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="shrink-0 text-xs">
                        {translate("card.notTrialBookable")}
                      </Badge>
                    )}
                  </div>
                </div>
              }
            >
              <div className="flex flex-1 flex-col gap-3 text-sm">
                {course.description ? (
                  <p className="text-muted-foreground line-clamp-2" dir="auto">
                    {course.description}
                  </p>
                ) : null}
                <dl className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-muted-foreground font-subtext tracking-label font-bold uppercase">
                      {translate("table.discipline")}
                    </dt>
                    <dd className="truncate" dir="auto">
                      {course.disciplineName}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground font-subtext tracking-label font-bold uppercase">
                      {translate("table.roster")}
                    </dt>
                    <dd className="tabular-nums">
                      {translate("card.eligibleRoster", {
                        count: course.eligibleRosterCount,
                      })}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground font-subtext tracking-label font-bold uppercase">
                      {translate("table.schedule")}
                    </dt>
                    <dd className="truncate" dir="auto">
                      {cadenceLabel(course)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground font-subtext tracking-label font-bold uppercase">
                      {translate("table.nextSession")}
                    </dt>
                    <dd className="tabular-nums">{nextSessionLabel(course)}</dd>
                  </div>
                </dl>
                <div className="mt-auto pt-1">{quickActions(course)}</div>
              </div>
            </SectionCard>
          ))}
        </div>
      )}

      <Pagination page={page} pageSize={pageSize} totalCount={totalCount} />
    </div>
  );
}
