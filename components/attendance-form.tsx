"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, ExternalLink, Save, Search, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link as UiLink } from "@/components/ui/link";
import { SubmitButton } from "@/components/ui/submit-button";
import { EmptyState } from "@/components/empty-state";
import { ProgressBar } from "@/components/progress-bar";
import { ScoreRing } from "@/components/score-ring";
import { SectionCard } from "@/components/section-card";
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
import { attendanceStatusTintClass, cn, ScoreThresholds } from "@/lib/utils";

export type AttendanceStudent = {
  studentId: string;
  name: string;
  photoKey: string | null;
  status: AttendanceStatusValue | null;
  source: string;
};

export type AttendanceSessionInfo = {
  id: string;
  courseId: string;
  courseName: string;
  disciplineName: string;
  locationName: string;
  trainerName: string | null;
  dateLabel: string;
  startTime: string;
  endTime: string;
  status: string;
};

type AttendanceFormProps = {
  session: AttendanceSessionInfo;
  canMark: boolean;
  canViewCourse: boolean;
  students: AttendanceStudent[];
  initialNotes: string;
  description?: string;
  includeAll: boolean;
  scopeHref: string;
  scopeLabel: string;
  checkinHref: string | null;
};

export function AttendanceForm({
  session,
  canMark,
  canViewCourse,
  students,
  initialNotes,
  description,
  includeAll,
  scopeHref,
  scopeLabel,
  checkinHref,
}: AttendanceFormProps) {
  const translate = useTranslations("Attendance.session");
  const translateAttendance = useTranslations("Attendance");
  const translateForm = useTranslations("Attendance.form");
  const translateStatus = useTranslations("Attendance.status");
  const [statuses, setStatuses] = useState<
    Record<string, AttendanceStatusOrNull>
  >(() =>
    Object.fromEntries(
      students.map((student) => [student.studentId, student.status]),
    ),
  );
  const [notes, setNotes] = useState(initialNotes);
  const [searchQuery, setSearchQuery] = useState("");
  const [state, formAction, isPending] = useActionState<
    AttendanceActionState,
    FormData
  >(async (previousState, formData) => {
    const result = await saveAttendanceAction(previousState, formData);
    if (result?.ok) {
      setNotes((current) => current.trim());
    }
    return result;
  }, undefined);
  useActionFeedback(state);

  const initialStatuses = useMemo(
    () =>
      Object.fromEntries(
        students.map((student) => [student.studentId, student.status]),
      ) as Record<string, AttendanceStatusOrNull>,
    [students],
  );
  const dirty =
    notes !== initialNotes ||
    students.some(
      (student) =>
        (statuses[student.studentId] ?? null) !==
        (initialStatuses[student.studentId] ?? null),
    );

  useEffect(() => {
    if (!dirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function handleAnchorClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target as Element | null;
      const anchor = target?.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search &&
        url.hash
      ) {
        return;
      }
      if (!window.confirm(translate("unsavedConfirm"))) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleAnchorClick, true);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleAnchorClick, true);
    };
  }, [dirty, translate]);

  const summary = summarizeAttendance(
    students.map((student) => statuses[student.studentId] ?? null),
  );
  const checkInPercent = summary.percent;
  const isCancelled = session.status === "CANCELLED";
  const query = searchQuery.trim().toLowerCase();
  const visibleStudents = query
    ? students.filter((student) => student.name.toLowerCase().includes(query))
    : students;

  function markAllPresent() {
    setStatuses(statusMapFor(students, "PRESENT"));
  }

  return (
    <form
      id="attendance-form"
      action={formAction}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="sessionId" value={session.id} />
      <input
        type="hidden"
        name="studentIds"
        value={students.map((student) => student.studentId).join(",")}
      />
      <input type="hidden" name="includeAll" value={includeAll ? "1" : "0"} />
      <div className="hidden">
        {students.map((student) => (
          <input
            key={student.studentId}
            type="hidden"
            name={`s_${student.studentId}`}
            value={statuses[student.studentId] ?? ""}
          />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <SectionCard
          className="min-w-0 lg:col-span-2"
          title={translate("attendanceTitle")}
          description={description}
          actions={
            <Button asChild variant="outline" size="sm">
              <Link href={scopeHref}>
                <Users aria-hidden="true" className="size-4" />
                {scopeLabel}
              </Link>
            </Button>
          }
        >
          {students.length === 0 ? (
            <EmptyState
              icon="attendance"
              compact
              title={
                includeAll
                  ? translate("emptyAll", { location: session.locationName })
                  : translate("emptyDiscipline", {
                      discipline: session.disciplineName,
                      location: session.locationName,
                    })
              }
              description={translate("assignHint", {
                discipline: session.disciplineName,
                location: session.locationName,
              })}
            />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {canMark ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={markAllPresent}
                  >
                    <Users aria-hidden="true" className="size-4" />
                    {translateForm("markAllPresent")}
                  </Button>
                ) : (
                  <span />
                )}
                <div className="relative w-full sm:w-56">
                  <Search
                    aria-hidden="true"
                    className="text-muted-foreground pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2"
                  />
                  <Input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={translate("searchPlaceholder")}
                    aria-label={translate("searchAria")}
                    className="ps-8"
                  />
                </div>
              </div>

              <div className="divide-border flex flex-col divide-y rounded-lg border">
                {visibleStudents.length === 0 ? (
                  <p className="text-muted-foreground p-4 text-sm">
                    {translate("searchEmpty")}
                  </p>
                ) : null}
                {visibleStudents.map((student) => {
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
                        <span
                          className="truncate text-sm font-medium"
                          dir="auto"
                        >
                          {student.name}
                        </span>
                        {student.source === "CHECKIN" ? (
                          <Badge
                            variant="secondary"
                            className="bg-info/10 text-info-text shrink-0 text-xs"
                          >
                            {translateForm("qr")}
                          </Badge>
                        ) : student.source === "MANUAL" ? (
                          <Badge variant="outline" className="shrink-0 text-xs">
                            {translateForm("manual")}
                          </Badge>
                        ) : null}
                      </div>
                      {canMark ? (
                        <div
                          role="group"
                          aria-label={translateForm("attendanceAria", {
                            name: student.name,
                          })}
                          className="flex flex-wrap gap-1"
                        >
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
                            : translateForm("notMarked")}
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
            </div>
          )}
        </SectionCard>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[calc(var(--app-header-height)+1rem)]">
          <SectionCard
            title={translate("summaryTitle")}
            description={
              session.trainerName
                ? `${session.dateLabel} · ${translate("trainer", {
                    name: session.trainerName,
                  })}`
                : session.dateLabel
            }
            actions={
              dirty ? (
                <Badge
                  variant="secondary"
                  className="bg-warning/10 text-warning-text text-xs"
                >
                  {translate("unsaved")}
                </Badge>
              ) : null
            }
          >
            <div className="flex flex-col gap-4 text-sm">
              <dl className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translateAttendance("table.course")}
                  </dt>
                  <dd className="text-end font-medium" dir="auto">
                    {canViewCourse ? (
                      <UiLink href={`/classes/${session.courseId}`}>
                        {session.courseName}
                      </UiLink>
                    ) : (
                      session.courseName
                    )}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translateAttendance("table.time")}
                  </dt>
                  <dd className="text-end font-mono text-xs">
                    {session.startTime}–{session.endTime}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translateAttendance("table.location")}
                  </dt>
                  <dd className="text-end font-medium" dir="auto">
                    {session.locationName}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translateAttendance("table.status")}
                  </dt>
                  <dd className="text-end">
                    <Badge
                      variant="secondary"
                      className={
                        isCancelled
                          ? "bg-muted text-muted-foreground text-xs"
                          : "bg-info/10 text-info-text text-xs"
                      }
                    >
                      {isCancelled
                        ? translateAttendance("status.cancelled")
                        : translateAttendance("status.scheduled")}
                    </Badge>
                  </dd>
                </div>
              </dl>

              {students.length > 0 ? (
                <div className="flex flex-col gap-3 border-t pt-3">
                  <h3 className="text-sm font-medium">
                    {translate("healthTitle")}
                  </h3>
                  {checkInPercent === null ? (
                    <p className="text-muted-foreground text-sm">
                      {translate("summaryEmpty")}
                    </p>
                  ) : (
                    <>
                      <div className="flex items-center gap-4">
                        <ScoreRing
                          score={checkInPercent / 100}
                          ariaLabel={translate("healthAria", {
                            percent: checkInPercent,
                          })}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium tabular-nums">
                            {translate("trainedCount", {
                              trained: summary.trained,
                              total: students.length,
                            })}
                          </p>
                          <div className="mt-2">
                            <ProgressBar
                              value={checkInPercent}
                              label={translate("healthProgressAria", {
                                percent: checkInPercent,
                              })}
                              tone={
                                checkInPercent >= ScoreThresholds.green * 100
                                  ? "rag-green"
                                  : checkInPercent >=
                                      ScoreThresholds.amber * 100
                                    ? "rag-amber"
                                    : "rag-red"
                              }
                            />
                          </div>
                        </div>
                      </div>
                      <div
                        className="flex flex-wrap gap-x-2 gap-y-1.5"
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
                          <Badge
                            variant="outline"
                            className="text-xs tabular-nums"
                          >
                            {translateForm("notMarked")} {summary.unmarked}
                          </Badge>
                        ) : null}
                      </div>
                    </>
                  )}
                </div>
              ) : null}

              <div className="flex flex-col gap-2 border-t pt-3">
                <label htmlFor="session-notes" className="text-sm font-medium">
                  {translate("notesLabel")}
                </label>
                {canMark ? (
                  <textarea
                    id="session-notes"
                    name="notes"
                    dir="auto"
                    rows={3}
                    maxLength={1000}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder={translate("notesPlaceholder")}
                    className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2"
                  />
                ) : (
                  <p
                    className="text-muted-foreground text-sm whitespace-pre-wrap"
                    dir="auto"
                  >
                    {notes || translate("notesEmpty")}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2 border-t pt-3">
                <p className="text-muted-foreground text-xs">
                  {translate("checkinHelper")}
                </p>
                {checkinHref ? (
                  <Button asChild variant="outline" size="sm">
                    <a href={checkinHref} target="_blank" rel="noreferrer">
                      <ExternalLink aria-hidden="true" className="size-4" />
                      {translate("checkinLink")}
                    </a>
                  </Button>
                ) : (
                  <p className="text-muted-foreground text-xs">
                    {translate("checkinUnavailable")}
                  </p>
                )}
              </div>

              {canMark ? (
                <div className="border-t pt-3">
                  <SubmitButton
                    pending={isPending}
                    disabled={isPending}
                    className="w-full"
                    icon={<Save aria-hidden="true" className="size-4" />}
                  >
                    {isPending
                      ? translateForm("saving")
                      : translateForm("save")}
                  </SubmitButton>
                </div>
              ) : null}

              {students.length === 0 ? (
                <p className="text-muted-foreground border-t pt-3 text-sm">
                  {translateAttendance("table.noStudents")}
                </p>
              ) : null}
            </div>
          </SectionCard>
        </aside>
      </div>
    </form>
  );
}
