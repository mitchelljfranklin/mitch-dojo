"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useActionState } from "react";
import { useFormatter, useTranslations } from "next-intl";

import { Award, CreditCard, RotateCcw, Save } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { updateQueryString } from "@/lib/query-string";
import { cn } from "@/lib/utils";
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
};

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
  canEdit: boolean;
  canBill: boolean;
  disciplines: BulkOption[];
  plans: BulkOption[];
};

export function StudentsTable({
  students,
  page,
  pageSize,
  totalCount,
  sort,
  canEdit,
  canBill,
  disciplines,
  plans,
}: StudentsTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const translate = useTranslations("Students");
  const formatter = useFormatter();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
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
  useActionFeedback(statusState ?? disciplinesState ?? enrollState);

  // Clear the selection once any bulk action succeeds — render-phase state
  // adjustment (React's blessed "adjust state during render" pattern; the
  // extra re-render is immediate and the state never escapes this branch).
  const [lastClearedFor, setLastClearedFor] =
    useState<BulkActionState>(undefined);
  const latestOk = [statusState, disciplinesState, enrollState].find(
    (state) => state?.ok,
  );
  if (latestOk && latestOk !== lastClearedFor) {
    setLastClearedFor(latestOk);
    setSelectedIds(new Set());
  }

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalCount);
  const selectedCount = selectedIds.size;
  const allPageSelected =
    students.length > 0 &&
    students.every((student) => selectedIds.has(student.id));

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
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(students.map((student) => student.id)));
    }
  }

  function toggleOne(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <div className="relative">
      <DataTableShell
        footer={
          <p className="text-muted-foreground text-xs">
            {translate("table.showing", { start, end, total: totalCount })}
          </p>
        }
      >
        <TableFrame embedded>
          <Table>
            <TableHeader>
              <TableRow>
                {canEdit ? (
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label={translate("table.selectAll")}
                      checked={allPageSelected}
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
                <TableHead className="hidden md:table-cell">
                  {translate("table.homeDojo")}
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
                />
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
                      className="focus-visible:ring-ring flex items-center gap-3 rounded-md hover:underline focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {student.photoKey ? (
                        <img
                          src={`/api/students/${student.id}/photo?v=${student.photoKey}`}
                          alt=""
                          className="size-8 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="bg-muted text-muted-foreground size-8 shrink-0 rounded-full text-center text-xs leading-8">
                          {student.firstName.charAt(0)}
                          {student.lastName.charAt(0)}
                        </span>
                      )}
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
                      className={cn("text-xs", STATUS_CLASSES[student.status])}
                    >
                      {translate(`status.${student.status}`)}
                    </Badge>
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
                  <TableCell className="text-muted-foreground text-sm tabular-nums">
                    {formatter.dateTime(new Date(student.joinedAt), {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableFrame>
      </DataTableShell>

      {canEdit && selectedCount > 0 ? (
        <div className="bg-background fixed inset-x-0 bottom-0 z-40 border-t shadow-lg">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
            <span className="text-sm font-medium">
              {translate("table.selected", { count: selectedCount })}
            </span>
            <form action={statusAction} className="flex items-center gap-2">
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
                className="flex items-center gap-2"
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
              <form action={enrollAction} className="flex items-center gap-2">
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
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSelectedIds(new Set())}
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
