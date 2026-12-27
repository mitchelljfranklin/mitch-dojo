"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Save, Users } from "lucide-react";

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
import {
  statusMapFor,
  summarizeAttendance,
  type AttendanceStatusOrNull,
} from "@/lib/attendance-session";
import { attendanceStatusTintClass, cn } from "@/lib/utils";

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
  const [statuses, setStatuses] = useState<
    Record<string, AttendanceStatusOrNull>
  >(() =>
    Object.fromEntries(
      students.map((student) => [student.studentId, student.status]),
    ),
  );
  useActionFeedback(state);

  const summary = summarizeAttendance(
    students.map((student) => statuses[student.studentId] ?? null),
  );

  function markAllPresent() {
    setStatuses(statusMapFor(students, "PRESENT"));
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
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={markAllPresent}
            >
              <Users aria-hidden="true" className="size-4" />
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
          <div
            className="flex flex-wrap items-center gap-1.5"
            aria-live="polite"
          >
            {ATTENDANCE_STATUSES.map((status) => {
              const count = summary.counts[status];
              return (
                <Badge
                  key={status}
                  variant="secondary"
                  className={cn(
                    "text-xs tabular-nums",
                    count > 0
                      ? attendanceStatusTintClass(status)
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {translateStatus(status)} {count}
                </Badge>
              );
            })}
            {summary.unmarked > 0 ? (
              <Badge variant="outline" className="text-xs tabular-nums">
                {translate("notMarked")} {summary.unmarked}
              </Badge>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="divide-border flex flex-col divide-y rounded-lg border">
        {students.map((student) => {
          const current = statuses[student.studentId] ?? null;
          return (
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
                <div
                  role="group"
                  aria-label={translate("attendanceAria", {
                    name: student.name,
                  })}
                  className="flex flex-wrap gap-1"
                >
                  <input
                    type="hidden"
                    name={`s_${student.studentId}`}
                    value={current ?? ""}
                  />
                  {ATTENDANCE_STATUSES.map((status) => {
                    const active = current === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setStatuses((previous) => ({
                            ...previous,
                            [student.studentId]: status,
                          }))
                        }
                        className={cn(
                          "focus-visible:ring-ring/50 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none",
                          active
                            ? attendanceStatusTintClass(status)
                            : "border-border bg-background text-muted-foreground hover:bg-muted/50",
                        )}
                      >
                        {active ? (
                          <CheckCircle2
                            aria-hidden="true"
                            className="me-1 inline size-3.5"
                          />
                        ) : null}
                        {translateStatus(status)}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <Badge
                  variant={student.status ? "secondary" : "outline"}
                  className={cn(
                    "text-xs",
                    student.status
                      ? attendanceStatusTintClass(student.status)
                      : "",
                  )}
                >
                  {student.status
                    ? translateStatus(student.status)
                    : translate("notMarked")}
                </Badge>
              )}
            </div>
          );
        })}
      </div>

      {state && !state.ok ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
