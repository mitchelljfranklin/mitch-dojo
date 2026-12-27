import Link from "next/link";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Download, Plus, RotateCcw, Upload, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { PageHeader } from "@/components/page-header";
import { FilterField } from "@/components/filter-bar";
import { FilterSearchBar } from "@/components/filter-search-bar";
import { UrlListPager } from "@/components/url-list-pager";
import { EmptyState } from "@/components/empty-state";
import { Link as UiLink } from "@/components/ui/link";
import { Pagination } from "@/components/pagination";
import { ViewToggle } from "@/components/view-toggle";
import { StudentsTable } from "./students-table";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  getStudentStatusCounts,
  listStudents,
  parseStudentSort,
  type StudentSort,
} from "@/lib/db/students";
import { getAttendanceRates } from "@/lib/db/reports";
import {
  parseStudentListView,
  STUDENTS_VIEW_COOKIE,
} from "@/lib/view-preference";
import { listDisciplines } from "@/lib/db/belts";
import { listAssignableLocations } from "@/lib/db/locations";
import { listActivePlansForSelection } from "@/lib/db/memberships";
import { parseStudentStatus, STUDENT_STATUSES } from "@/lib/schemas/student";
import { parsePageParam } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Students");
  return { title: translate("metaTitle") };
}

const SORT_LABEL_KEYS: Record<StudentSort, string> = {
  name: "name",
  "name-desc": "nameDesc",
  newest: "newest",
  oldest: "oldest",
};

type StudentsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function StudentsPage({
  searchParams,
}: StudentsPageProps) {
  const user = await requirePermission(PERMISSIONS.STUDENTS_VIEW);
  const translate = await getTranslations("Students");
  const canCreateStudent = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_CREATE,
  );

  const query = await searchParams;
  const cookieStore = await cookies();
  const view = parseStudentListView(
    cookieStore.get(STUDENTS_VIEW_COOKIE)?.value,
  );
  const sort = parseStudentSort(query.sort);
  const page = parsePageParam(query.page);
  const [locations, allDisciplines, statusCounts] = await Promise.all([
    listAssignableLocations(),
    listDisciplines(),
    getStudentStatusCounts(),
  ]);
  const statusFilter = parseStudentStatus(query.status);
  const locationFilter = locations.some(
    (location) => location.id === query.locationId,
  )
    ? query.locationId
    : undefined;
  const disciplineFilter = allDisciplines.some(
    (discipline) => discipline.id === query.disciplineId,
  )
    ? query.disciplineId
    : undefined;
  const { students, totalCount, pageSize } = await listStudents({
    query: query.query,
    status: statusFilter,
    locationId: locationFilter,
    disciplineId: disciplineFilter,
    sort,
    page,
  });
  const canEdit = hasPermission(user.permissions, PERMISSIONS.STUDENTS_EDIT);
  const canBill = hasPermission(user.permissions, PERMISSIONS.MEMBERSHIPS_EDIT);
  const canViewAnalytics = hasPermission(
    user.permissions,
    PERMISSIONS.ANALYTICS_VIEW,
  );
  const [plans, attendanceRates] = await Promise.all([
    canBill ? listActivePlansForSelection() : Promise.resolve([]),
    canViewAnalytics ? getAttendanceRates(90) : Promise.resolve(null),
  ]);
  const attendanceByStudent: Record<string, number | null> = {};
  for (const row of attendanceRates?.rows ?? []) {
    attendanceByStudent[row.studentId] = row.ratePercent;
  }
  const hasFilters =
    Boolean(query.query) ||
    Boolean(statusFilter) ||
    Boolean(locationFilter) ||
    Boolean(disciplineFilter);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Users}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/students/households">
                <Users aria-hidden="true" className="size-4" />
                {translate("actions.households")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <a href="/api/students/export">
                <Download aria-hidden="true" className="size-4" />
                {translate("actions.export")}
              </a>
            </Button>
            {canCreateStudent ? (
              <Button asChild variant="outline">
                <Link href="/students/import">
                  <Upload aria-hidden="true" className="size-4" />
                  {translate("actions.import")}
                </Link>
              </Button>
            ) : null}
            {canCreateStudent ? (
              <Button asChild>
                <Link href="/students/new">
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
              <FilterField label={translate("filters.status")} htmlFor="status">
                <AutoSubmitSelect
                  name="status"
                  defaultValue={statusFilter ?? ""}
                  key={`status-${statusFilter ?? ""}`}
                  emptyOptionLabel={translate("filters.anyStatus")}
                  id="status"
                  className="w-36"
                  ariaLabel={translate("filters.statusAria")}
                  options={STUDENT_STATUSES.map((status) => ({
                    value: status,
                    label: translate(`status.${status}`),
                  }))}
                />
              </FilterField>
              <FilterField
                label={translate("filters.location")}
                htmlFor="locationId"
              >
                <AutoSubmitSelect
                  name="locationId"
                  defaultValue={locationFilter ?? ""}
                  key={`location-${locationFilter ?? ""}`}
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
                label={translate("filters.discipline")}
                htmlFor="disciplineId"
              >
                <AutoSubmitSelect
                  name="disciplineId"
                  defaultValue={disciplineFilter ?? ""}
                  key={`discipline-${disciplineFilter ?? ""}`}
                  emptyOptionLabel={translate("filters.allDisciplines")}
                  id="disciplineId"
                  className="w-44"
                  ariaLabel={translate("filters.disciplineAria")}
                  options={allDisciplines.map((discipline) => ({
                    value: discipline.id,
                    label: discipline.name,
                  }))}
                />
              </FilterField>
              <FilterField label={translate("filters.sort")} htmlFor="sort">
                <AutoSubmitSelect
                  name="sort"
                  defaultValue={sort}
                  key={`sort-${sort}`}
                  id="sort"
                  className="w-44"
                  ariaLabel={translate("filters.sortAria")}
                  options={(Object.keys(SORT_LABEL_KEYS) as StudentSort[]).map(
                    (value) => ({
                      value,
                      label: translate(`sort.${SORT_LABEL_KEYS[value]}`),
                    }),
                  )}
                />
              </FilterField>
              {hasFilters ? (
                <Button asChild variant="ghost" size="sm">
                  <Link href="/students">
                    <RotateCcw aria-hidden="true" className="size-4" />
                    {translate("filters.clear")}
                  </Link>
                </Button>
              ) : null}
              <ViewToggle
                value={view}
                cookieName={STUDENTS_VIEW_COOKIE}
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

      {students.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon="students"
            title={translate("empty.filtered")}
            description=""
            compact
          />
        ) : (
          <EmptyState
            icon="students"
            title={translate("empty.title")}
            description={
              canCreateStudent
                ? translate("empty.create")
                : translate("empty.readOnly")
            }
            action={
              canCreateStudent ? (
                <div className="flex items-center gap-3">
                  <UiLink href="/students/new">{translate("empty.add")}</UiLink>
                  <UiLink variant="muted" href="/students/import">
                    {translate("empty.import")}
                  </UiLink>
                </div>
              ) : undefined
            }
          />
        )
      ) : (
        <>
          <StudentsTable
            key={view}
            students={students.map((student) => ({
              id: student.id,
              firstName: student.firstName,
              lastName: student.lastName,
              email: student.email,
              status: student.status,
              primaryLocationName: student.primaryLocationName,
              locationCount: student.locationCount,
              joinedAt: student.joinedAt,
              photoKey: student.photoKey,
              disciplineNames: student.disciplineNames,
              beltName: student.beltName,
              beltColorHex: student.beltColorHex,
              attendanceRate: attendanceByStudent[student.id] ?? null,
            }))}
            page={page}
            pageSize={pageSize}
            totalCount={totalCount}
            sort={sort}
            view={view}
            statusCounts={statusCounts}
            showAttendance={canViewAnalytics}
            canEdit={canEdit}
            canBill={canBill}
            disciplines={
              canEdit
                ? allDisciplines.map((discipline) => ({
                    id: discipline.id,
                    name: discipline.name,
                  }))
                : []
            }
            plans={plans.map((plan) => ({ id: plan.id, name: plan.name }))}
          />
          <Pagination page={page} pageSize={pageSize} totalCount={totalCount} />
        </>
      )}
    </div>
  );
}
