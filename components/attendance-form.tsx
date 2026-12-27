"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Save } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  saveAttendanceAction,
  type AttendanceActionState,
} from "@/lib/actions/attendance";
import {
  ATTENDANCE_STATUSES,
  type AttendanceStatusValue,
} from "@/lib/schemas/attendance";
import { cn } from "@/lib/utils";

export type AttendanceStudent = {
  studentId: string;
  name: string;
  photoKey: string | null;
  status: AttendanceStatusValue | null;
  source: string;
};

type AttendanceFormProps = {
  sessionId: string;
  canMark: boolean;
  students: AttendanceStudent[];
};

const SELECT_CLASS =
  "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:outline-none sm:w-44";

function statusClass(status: AttendanceStatusValue | null): string {
  switch (status) {
    case "PRESENT":
      return "border-success/30 bg-success/10 text-success-text";
    case "LATE":
      return "border-warning/30 bg-warning/10 text-warning-text";
    case "EXCUSED":
      return "border-border bg-muted text-muted-foreground";
    case "ABSENT":
      return "border-destructive/30 bg-destructive/10 text-destructive-text";
    default:
      return "";
  }
}

function applyStatusClass(select: HTMLSelectElement) {
  select.className = cn(
    SELECT_CLASS,
    statusClass(select.value as AttendanceStatusValue),
  );
}

export function AttendanceForm({
  sessionId,
  canMark,
  students,
}: AttendanceFormProps) {
  const translate = useTranslations("Attendance.form");
  const translateStatus = useTranslations("Attendance.status");
  const [state, formAction, isPending] = useActionState<
    AttendanceActionState,
    FormData
  >(saveAttendanceAction, undefined);
  useActionFeedback(state);

  function markAllPresent() {
    const form = document.getElementById(
      "attendance-form",
    ) as HTMLFormElement | null;
    if (!form) return;
    for (const student of students) {
      const select = form.elements.namedItem(
        `s_${student.studentId}`,
      ) as HTMLSelectElement | null;
      if (select) {
        select.value = "PRESENT";
        applyStatusClass(select);
      }
    }
  }

  return (
    <form
      id="attendance-form"
      action={formAction}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="sessionId" value={sessionId} />
      <input
        type="hidden"
        name="studentIds"
        value={students.map((student) => student.studentId).join(",")}
      />

      {canMark ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={markAllPresent}
          >
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {translate("markAllPresent")}
          </Button>
          <SubmitButton
            pending={isPending}
            disabled={isPending}
            icon={<Save aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("saving") : translate("save")}
          </SubmitButton>
        </div>
      ) : null}

      <div className="divide-border flex flex-col divide-y rounded-lg border">
        {students.map((student) => (
          <div
            key={student.studentId}
            className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-center gap-3">
              {student.photoKey ? (
                <img
                  src={`/api/students/${student.studentId}/photo?v=${student.photoKey}`}
                  alt=""
                  className="size-8 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="bg-muted text-muted-foreground grid size-8 shrink-0 place-items-center rounded-full text-xs font-medium">
                  {student.name.charAt(0)}
                </span>
              )}
              <span className="truncate text-sm font-medium" dir="auto">
                {student.name}
              </span>
              {student.source === "CHECKIN" ? (
                <Badge variant="secondary" className="shrink-0 text-xs">
                  {translate("qr")}
                </Badge>
              ) : null}
            </div>
            {canMark ? (
              <select
                key={`${student.studentId}-${student.status ?? "none"}`}
                aria-label={translate("attendanceAria", { name: student.name })}
                name={`s_${student.studentId}`}
                defaultValue={student.status ?? "ABSENT"}
                onChange={(event) => applyStatusClass(event.currentTarget)}
                className={cn(SELECT_CLASS, statusClass(student.status))}
              >
                {ATTENDANCE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {translateStatus(status)}
                  </option>
                ))}
              </select>
            ) : (
              <Badge
                variant={student.status ? "secondary" : "outline"}
                className={cn(
                  "text-xs",
                  student.status ? statusClass(student.status) : "",
                )}
              >
                {student.status
                  ? translateStatus(student.status)
                  : translate("notMarked")}
              </Badge>
            )}
          </div>
        ))}
      </div>

      {state && !state.ok ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
