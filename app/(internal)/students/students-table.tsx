"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useActionState } from "react";
import { useFormatter, useTranslations } from "next-intl";

import {
  Award,
  CreditCard,
  Download,
  Eye,
  Pencil,
  RotateCcw,
  Save,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ProgressBar } from "@/components/progress-bar";
import { SubmitButton } from "@/components/ui/submit-button";
import { DataTableColumnHeader } from "@/components/data-table-column-header";
import { DataTableShell, TableFrame } from "@/components/data-table-shell";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { STUDENT_STATUSES, type StudentStatus } from "@/lib/schemas/student";
import type { StudentSort } from "@/lib/db/students";
import type { ListView } from "@/lib/view-preference";
import { updateQueryString } from "@/lib/query-string";
import { cn, ScoreThresholds } from "@/lib/utils";
import { pruneSelection, toggleSelection } from "@/lib/selection";
import {
  bulkAssignDisciplinesAction,
  bulkEnrollAction,
  bulkSetStatusAction,
  type BulkActionState,
} from "@/lib/actions/students";
import { useActionFeedback } from "@/hooks/use-action-feedback";

type StudentRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  status: StudentStatus;
  primaryLocationName: string | null;
  locationCount: number;
  joinedAt: Date | string;
  photoKey: string | null;
  disciplineNames: string[];
  beltName: string | null;
  beltColorHex: string | null;
  attendanceRate: number | null;
};

function StudentAvatar({
  student,
  size = "sm",
}: {
  student: StudentRow;
  size?: "sm" | "md";
}) {
  const dimension = size === "md" ? "size-10" : "size-8";
  if (student.photoKey) {
    return (
      <img
        src={`/api/students/${student.id}/photo?v=${student.photoKey}`}
        alt=""
        className={cn(dimension, "shrink-0 rounded-full object-cover")}
      />
    );
  }
  return (
    <span
      className={cn(
        "bg-muted text-muted-foreground grid shrink-0 place-items-center rounded-full text-xs font-medium",
        dimension,
      )}
    >
      {student.firstName.charAt(0)}
      {student.lastName.charAt(0)}
    </span>
  );
}

type BulkOption = { id: string; name: string };

const STATUS_CLASSES: Record<StudentStatus, string> = {
  TRIAL: "bg-info/10 text-info-text",
  ACTIVE: "bg-success/10 text-success-text",
  INACTIVE: "bg-muted text-muted-foreground",
  ALUMNI: "bg-secondary text-secondary-foreground",
};

type StudentsTableProps = {
  students: StudentRow[];
  page: number;
  pageSize: number;
  totalCount: number;
  sort: StudentSort;
  view: ListView;
  statusCounts: Record<StudentStatus, number>;
  showAttendance: boolean;
  canEdit: boolean;
  canBill: boolean;
  disciplines: BulkOption[];
  plans: BulkOption[];
  pagination?: ReactNode;
};

export function StudentsTable({
  students,
  page,
  pageSize,
  totalCount,
  sort,
  view,
  statusCounts,
  showAttendance,
  canEdit,
  canBill,
  disciplines,
  plans,
  pagination,
}: StudentsTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const translate = useTranslations("Students");
  const translateCommon = useTranslations("Common");
  const formatter = useFormatter();
  const selectableIds = students.map((student) => student.id);
  const selectableKey = selectableIds.join("\u0000");
  const [selectedState, setSelectedState] = useState<Set<string>>(new Set());
  const [selectionKey, setSelectionKey] = useState(selectableKey);
  const [statusState, statusAction, statusPending] = useActionState<
    BulkActionState,
    FormData
  >(bulkSetStatusAction, undefined);
  const [disciplinesState, disciplinesAction, disciplinesPending] =
    useActionState<BulkActionState, FormData>(
      bulkAssignDisciplinesAction,
      undefined,
    );
  const [enrollState, enrollAction, enrollPending] = useActionState<
    BulkActionState,
    FormData
  >(bulkEnrollAction, undefined);
  useActionFeedback(statusState);
  useActionFeedback(disciplinesState);
  useActionFeedback(enrollState);

  // Clear the selection once any bulk action succeeds — render-phase state
  // adjustment per action keeps later actions from being masked by an earlier
  // success state.
  const [clearedStates, setClearedStates] = useState<{
    status?: BulkActionState;
    disciplines?: BulkActionState;
    enroll?: BulkActionState;
  }>({});
  const statusOk = statusState?.ok ? statusState : undefined;
  const disciplinesOk = disciplinesState?.ok ? disciplinesState : undefined;
  const enrollOk = enrollState?.ok ? enrollState : undefined;
  if (
    (statusOk && statusOk !== clearedStates.status) ||
    (disciplinesOk && disciplinesOk !== clearedStates.disciplines) ||
    (enrollOk && enrollOk !== clearedStates.enroll)
  ) {
    setClearedStates({
      status: statusOk,
      disciplines: disciplinesOk,
      enroll: enrollOk,
    });
    setSelectedState(new Set());
  }

  // Reconcile the stored selection whenever pagination, filters or sorting
  // change the visible rows, so hidden students cannot remain selected or
  // reappear later.
  if (selectionKey !== selectableKey) {
    setSelectionKey(selectableKey);
    setSelectedState((previous) => {
      const pruned = pruneSelection(previous, selectableIds);
      return pruned.size === previous.size ? previous : pruned;
    });
  }
  const selectedIds = pruneSelection(selectedState, selectableIds);

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalCount);
  const selectedCount = selectedIds.size;
  const allPageSelected =
    students.length > 0 &&
    students.every((student) => selectedIds.has(student.id));
  const somePageSelected = students.some((student) =>
    selectedIds.has(student.id),
  );

  function handleSort(column: string, direction: "asc" | "desc") {
    const nextSort: StudentSort =
      column === "name"
        ? direction === "asc"
          ? "name"
          : "name-desc"
        : direction === "asc"
          ? "oldest"
          : "newest";
    const queryString = updateQueryString(searchParams.toString(), {
      sort: nextSort,
      page: null,
    });
    router.push(queryString ? `${pathname}?${queryString}` : pathname);
  }

  function toggleAll() {
    if (allPageSelected) {
      setSelectedState(new Set());
    } else {
      setSelectedState(new Set(selectableIds));
    }
  }

  function toggleOne(id: string) {
    setSelectedState((current) =>
      toggleSelection(current, selectableIds, id, !current.has(id)),
    );
  }

  return (
    <div
      className={cn(
        "relative",
        canEdit && selectedCount > 0 && "pb-64 sm:pb-36",
      )}
    >
      <DataTableShell
        title={translate("table.allTitle")}
        description={translate("table.showing", {
          start,
          end,
          total: totalCount,
        })}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {STUDENT_STATUSES.filter((status) => statusCounts[status] > 0).map(
              (status) => (
                <Badge
                  key={status}
                  variant="secondary"
                  className={cn("text-xs", STATUS_CLASSES[status])}
                >
                  {translate(`status.${status}`)} {statusCounts[status]}
                </Badge>
              ),
            )}
          </div>
        }
      >
        {view === "cards" ? (
          <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {students.map((student) => (
              <div
                key={student.id}
                className="border-border/60 flex h-full flex-col gap-4 rounded-lg border p-4"
              >
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {canEdit ? (
                      <Checkbox
                        aria-label={translate("table.select", {
                          name: `${student.firstName} ${student.lastName}`,
                        })}
                        checked={selectedIds.has(student.id)}
                        onCheckedChange={() => toggleOne(student.id)}
                      />
                    ) : null}
                    <Link
                      href={`/students/${student.id}`}
                      className="focus-visible:ring-ring/50 flex min-w-0 items-center gap-3 rounded-md outline-none focus-visible:ring-2"
                    >
                      <StudentAvatar student={student} size="md" />
                      <span className="flex min-w-0 flex-col">
                        <span
                          className="truncate text-sm font-medium"
                          dir="auto"
                        >
                          {student.firstName} {student.lastName}
                        </span>
                        {student.email ? (
                          <span
                            className="text-muted-foreground truncate text-xs"
                            dir="auto"
                          >
                            {student.email}
                          </span>
                        ) : null}
                      </span>
                    </Link>
                  </div>
                  <Badge
                    variant="secondary"
                    className={cn(
                      "shrink-0 text-xs",
                      STATUS_CLASSES[student.status],
                    )}
                  >
                    {translate(`status.${student.status}`)}
                  </Badge>
                </div>
                <dl className="flex flex-col gap-2 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <dt className="text-muted-foreground">
                      {translate("table.disciplines")}
                    </dt>
                    <dd className="flex flex-wrap justify-end gap-1">
                      {student.disciplineNames.length > 0 ? (
                        student.disciplineNames.map((name) => (
                          <Badge
                            key={name}
                            variant="outline"
                            className="text-xs"
                            dir="auto"
                          >
                            {name}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">
                      {translate("table.homeDojo")}
                    </dt>
                    <dd className="text-end">
                      {student.primaryLocationName ?? "—"}
                      {student.locationCount > 1 ? (
                        <span className="text-muted-foreground">
                          {" "}
                          {translate("table.more", {
                            count: student.locationCount - 1,
                          })}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">
                      {translate("table.belt")}
                    </dt>
                    <dd className="flex items-center gap-1.5">
                      {student.beltName ? (
                        <>
                          {student.beltColorHex ? (
                            <span
                              aria-hidden="true"
                              className="border-border size-3 shrink-0 rounded-full border"
                              style={{ backgroundColor: student.beltColorHex }}
                            />
                          ) : null}
                          <span dir="auto">{student.beltName}</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </dd>
                  </div>
                  {showAttendance ? (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">
                        {translate("table.attendance")}
                      </dt>
                      <dd className="flex items-center gap-2">
                        {student.attendanceRate !== null ? (
                          <>
                            <div className="w-20">
                              <ProgressBar
                                value={student.attendanceRate}
                                label={translate("table.attendanceAria", {
                                  name: `${student.firstName} ${student.lastName}`,
                                })}
                                tone={
                                  student.attendanceRate >=
                                  ScoreThresholds.green * 100
                                    ? "rag-green"
                                    : student.attendanceRate >=
                                        ScoreThresholds.amber * 100
                                      ? "rag-amber"
                                      : "rag-red"
                                }
                              />
                            </div>
                            <span className="text-muted-foreground w-9 text-end text-xs tabular-nums">
                              {student.attendanceRate}%
                            </span>
                          </>
                        ) : (
                          <span className="text-muted-foreground text-xs">
                            —
                          </span>
                        )}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">
                      {translate("table.joined")}
                    </dt>
                    <dd className="text-muted-foreground tabular-nums">
                      {formatter.dateTime(new Date(student.joinedAt), {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </dd>
                  </div>
                </dl>
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={`/students/${student.id}`}
                      aria-label={`${translate("table.open")} ${student.firstName} ${student.lastName}`}
                    >
                      <Eye aria-hidden="true" className="size-4" />
                      {translate("table.open")}
                    </Link>
                  </Button>
                  {canEdit ? (
                    <Button asChild size="sm" variant="ghost">
                      <Link
                        href={`/students/${student.id}/edit`}
                        aria-label={`${translateCommon("edit")} ${student.firstName} ${student.lastName}`}
                      >
                        <Pencil aria-hidden="true" className="size-4" />
                        {translateCommon("edit")}
                      </Link>
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <TableFrame embedded>
            <Table>
              <TableHeader>
                <TableRow>
                  {canEdit ? (
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label={translate("table.selectAll")}
                        checked={
                          allPageSelected
                            ? true
                            : somePageSelected
                              ? "indeterminate"
                              : false
                        }
                        onCheckedChange={toggleAll}
                      />
                    </TableHead>
                  ) : null}
                  <DataTableColumnHeader
                    column="name"
                    label={translate("table.student")}
                    sortKey={
                      sort === "name" || sort === "name-desc" ? "name" : null
                    }
                    sortDirection={
                      sort === "name-desc"
                        ? "desc"
                        : sort === "name"
                          ? "asc"
                          : null
                    }
                    onSort={handleSort}
                  />
                  <TableHead>{translate("table.status")}</TableHead>
                  <TableHead className="hidden lg:table-cell">
                    {translate("table.disciplines")}
                  </TableHead>
                  <TableHead className="hidden md:table-cell">
                    {translate("table.homeDojo")}
                  </TableHead>
                  {showAttendance ? (
                    <TableHead className="hidden lg:table-cell">
                      {translate("table.attendance")}
                    </TableHead>
                  ) : null}
                  <TableHead className="hidden md:table-cell">
                    {translate("table.belt")}
                  </TableHead>
                  <DataTableColumnHeader
                    column="joined"
                    label={translate("table.joined")}
                    sortKey={
                      sort === "newest" || sort === "oldest" ? "joined" : null
                    }
                    sortDirection={
                      sort === "oldest"
                        ? "asc"
                        : sort === "newest"
                          ? "desc"
                          : null
                    }
                    onSort={handleSort}
                    className="hidden xl:table-cell"
                  />
                  <TableHead>
                    <span className="sr-only">
                      {translate("table.actions")}
                    </span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((student) => (
                  <TableRow key={student.id}>
                    {canEdit ? (
                      <TableCell>
                        <Checkbox
                          aria-label={translate("table.select", {
                            name: `${student.firstName} ${student.lastName}`,
                          })}
                          checked={selectedIds.has(student.id)}
                          onCheckedChange={() => toggleOne(student.id)}
                        />
                      </TableCell>
                    ) : null}
                    <TableCell>
                      <Link
                        href={`/students/${student.id}`}
                        className="focus-visible:ring-ring/50 flex items-center gap-3 rounded-md hover:underline focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <StudentAvatar student={student} />
                        <span className="flex min-w-0 flex-col">
                          <span
                            className="truncate text-sm font-medium"
                            dir="auto"
                          >
                            {student.firstName} {student.lastName}
                          </span>
                          {student.email ? (
                            <span
                              className="text-muted-foreground truncate text-xs"
                              dir="auto"
                            >
                              {student.email}
                            </span>
                          ) : null}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={cn(
                          "text-xs",
                          STATUS_CLASSES[student.status],
                        )}
                      >
                        {translate(`status.${student.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden text-sm lg:table-cell">
                      {student.disciplineNames.length > 0 ? (
                        <span className="flex flex-wrap gap-1">
                          {student.disciplineNames.map((name) => (
                            <Badge
                              key={name}
                              variant="outline"
                              className="text-xs"
                              dir="auto"
                            >
                              {name}
                            </Badge>
                          ))}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="hidden text-sm md:table-cell">
                      {student.primaryLocationName ?? "—"}
                      {student.locationCount > 1 ? (
                        <span className="text-muted-foreground">
                          {" "}
                          {translate("table.more", {
                            count: student.locationCount - 1,
                          })}
                        </span>
                      ) : null}
                    </TableCell>
                    {showAttendance ? (
                      <TableCell className="hidden lg:table-cell">
                        {student.attendanceRate !== null ? (
                          <div className="flex min-w-24 items-center gap-2">
                            <div className="flex-1">
                              <ProgressBar
                                value={student.attendanceRate}
                                label={translate("table.attendanceAria", {
                                  name: `${student.firstName} ${student.lastName}`,
                                })}
                                tone={
                                  student.attendanceRate >=
                                  ScoreThresholds.green * 100
                                    ? "rag-green"
                                    : student.attendanceRate >=
                                        ScoreThresholds.amber * 100
                                      ? "rag-amber"
                                      : "rag-red"
                                }
                              />
                            </div>
                            <span className="text-muted-foreground w-9 text-end text-xs tabular-nums">
                              {student.attendanceRate}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground text-xs">
                            —
                          </span>
                        )}
                      </TableCell>
                    ) : null}
                    <TableCell className="hidden md:table-cell">
                      {student.beltName ? (
                        <span className="inline-flex items-center gap-1.5 text-sm">
                          {student.beltColorHex ? (
                            <span
                              aria-hidden="true"
                              className="border-border size-3 shrink-0 rounded-full border"
                              style={{ backgroundColor: student.beltColorHex }}
                            />
                          ) : null}
                          <span dir="auto">{student.beltName}</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-sm tabular-nums xl:table-cell">
                      {formatter.dateTime(new Date(student.joinedAt), {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex items-center justify-end gap-1">
                        <Button asChild size="sm" variant="outline">
                          <Link
                            href={`/students/${student.id}`}
                            aria-label={`${translate("table.open")} ${student.firstName} ${student.lastName}`}
                          >
                            <Eye aria-hidden="true" className="size-4" />
                            {translate("table.open")}
                          </Link>
                        </Button>
                        {canEdit ? (
                          <Button asChild size="sm" variant="ghost">
                            <Link
                              href={`/students/${student.id}/edit`}
                              aria-label={`${translateCommon("edit")} ${student.firstName} ${student.lastName}`}
                            >
                              <Pencil aria-hidden="true" className="size-4" />
                            </Link>
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        )}
      </DataTableShell>
      {pagination}

      {canEdit && selectedCount > 0 ? (
        <div className="bg-background fixed inset-x-0 bottom-0 z-40 max-h-[45vh] overflow-y-auto border-t shadow-lg sm:max-h-none sm:overflow-visible">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
            <span className="text-sm font-medium">
              {translate("table.selected", { count: selectedCount })}
            </span>
            <form
              action={statusAction}
              className="flex flex-wrap items-center gap-2"
            >
              {Array.from(selectedIds).map((id) => (
                <input key={id} type="hidden" name="ids" value={id} />
              ))}
              <select
                name="status"
                required
                defaultValue=""
                className="border-input bg-background h-8 rounded-md border px-2 text-xs"
                aria-label={translate("table.statusAria")}
              >
                <option value="" disabled>
                  {translate("table.setStatus")}
                </option>
                {STUDENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {translate(`status.${status}`)}
                  </option>
                ))}
              </select>
              <SubmitButton
                type="submit"
                size="sm"
                variant="outline"
                disabled={statusPending}
                icon={<Save aria-hidden="true" className="size-4" />}
              >
                {statusPending
                  ? translate("table.applying")
                  : translate("table.apply")}
              </SubmitButton>
            </form>
            {disciplines.length > 0 ? (
              <form
                action={disciplinesAction}
                className="flex flex-wrap items-center gap-2"
              >
                {Array.from(selectedIds).map((id) => (
                  <input key={id} type="hidden" name="ids" value={id} />
                ))}
                <select
                  name="disciplineIds"
                  required
                  defaultValue=""
                  className="border-input bg-background h-8 rounded-md border px-2 text-xs"
                  aria-label={translate("table.disciplineAria")}
                >
                  <option value="" disabled>
                    {translate("table.assignDiscipline")}
                  </option>
                  {disciplines.map((discipline) => (
                    <option key={discipline.id} value={discipline.id}>
                      {discipline.name}
                    </option>
                  ))}
                </select>
                <SubmitButton
                  type="submit"
                  size="sm"
                  variant="outline"
                  disabled={disciplinesPending}
                  icon={<Award aria-hidden="true" className="size-4" />}
                >
                  {disciplinesPending
                    ? translate("table.assigning")
                    : translate("table.assign")}
                </SubmitButton>
              </form>
            ) : null}
            {canBill && plans.length > 0 ? (
              <form
                action={enrollAction}
                className="flex flex-wrap items-center gap-2"
              >
                {Array.from(selectedIds).map((id) => (
                  <input key={id} type="hidden" name="ids" value={id} />
                ))}
                <select
                  name="planId"
                  required
                  defaultValue=""
                  className="border-input bg-background h-8 rounded-md border px-2 text-xs"
                  aria-label={translate("table.planAria")}
                >
                  <option value="" disabled>
                    {translate("table.enrollPlan")}
                  </option>
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name}
                    </option>
                  ))}
                </select>
                <SubmitButton
                  type="submit"
                  size="sm"
                  variant="outline"
                  disabled={enrollPending}
                  icon={<CreditCard aria-hidden="true" className="size-4" />}
                >
                  {enrollPending
                    ? translate("table.enrolling")
                    : translate("table.enroll")}
                </SubmitButton>
              </form>
            ) : null}
            <Button asChild size="sm" variant="outline">
              <a
                href={`/api/students/export?ids=${encodeURIComponent(
                  Array.from(selectedIds).join(","),
                )}`}
              >
                <Download aria-hidden="true" className="size-4" />
                {translate("table.exportSelected")}
              </a>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSelectedState(new Set())}
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              {translate("table.clear")}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
