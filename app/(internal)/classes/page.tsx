import Link from "next/link";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  CalendarDays,
  GraduationCap,
  Plus,
  RotateCcw,
  Upload,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { PageHeader } from "@/components/page-header";
import { FilterField } from "@/components/filter-bar";
import { FilterSearchBar } from "@/components/filter-search-bar";
import { UrlListPager } from "@/components/url-list-pager";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { SectionCard } from "@/components/section-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { parseIdParam, parsePageParam } from "@/lib/query-params";
import { listCourses, type CourseSort } from "@/lib/db/courses";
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

export default async function ClassesPage({ searchParams }: ClassesPageProps) {
  const user = await requirePermission(PERMISSIONS.CLASSES_VIEW);
  const translate = await getTranslations("Classes");
  const canEdit = hasPermission(user.permissions, PERMISSIONS.CLASSES_EDIT);
  const canImportAttendance = hasPermission(
    user.permissions,
    PERMISSIONS.ATTENDANCE_MARK,
  );

  const query = await searchParams;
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
  const hasFilters =
    Boolean(query.query) || Boolean(locationId) || Boolean(trainerId);

  return (
    <div className="flex flex-col gap-6">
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
                  key={`location-${locationId ?? ""}`}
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
                  key={`trainer-${trainerId ?? ""}`}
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
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <Link
              key={course.id}
              href={`/classes/${course.id}`}
              className="focus-visible:ring-ring/50 block h-full rounded-xl focus-visible:ring-2 focus-visible:outline-none"
            >
              <SectionCard
                className="hover:bg-accent/40 h-full transition-colors"
                title={course.name}
                description={`${course.locationName}${
                  course.trainerName ? ` · ${course.trainerName}` : ""
                }`}
                actions={
                  course.isActive ? undefined : (
                    <Badge variant="outline" className="shrink-0">
                      {translate("card.inactive")}
                    </Badge>
                  )
                }
              >
                <div className="text-muted-foreground flex flex-col gap-2 text-sm">
                  {course.description ? (
                    <p className="line-clamp-2">{course.description}</p>
                  ) : null}
                  <span className="text-xs">
                    {translate("card.weeklySlots", {
                      count: course.weeklySlotCount,
                    })}
                  </span>
                </div>
              </SectionCard>
            </Link>
          ))}
        </div>
      )}

      <Pagination page={page} pageSize={pageSize} totalCount={totalCount} />
    </div>
  );
}
