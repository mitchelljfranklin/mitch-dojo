"use client";

import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, Loader2, RotateCcw, UserRound } from "lucide-react";

import { ProgressBar } from "@/components/progress-bar";
import { Button } from "@/components/ui/button";
import { CHECKIN_UNDO_WINDOW_SECONDS } from "@/lib/checkin-rules";
import { checkInAction, undoCheckinAction } from "./actions";

type RosterStudent = {
  studentId: string;
  name: string;
  checkedIn: boolean;
  markedAt: string | null;
  canUndo: boolean;
  blockedByStaff: boolean;
};

type LocalState = Pick<RosterStudent, "checkedIn" | "markedAt" | "canUndo">;

type CheckinRosterProps = {
  token: string;
  sessionId: string;
  kiosk: boolean;
  students: RosterStudent[];
};

function isRedirectError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.startsWith("NEXT_REDIRECT"),
  );
}

// Tap-to-check-in roster with instant optimistic confirmation, pending lock
// (no double taps) and a short guarded undo for kiosk-created check-ins.
export function CheckinRoster({
  token,
  sessionId,
  kiosk,
  students,
}: CheckinRosterProps) {
  const translate = useTranslations("Checkin");
  const formatter = useFormatter();
  const [overrides, setOverrides] = useState<Record<string, LocalState>>({});
  const [renderedStudents, setRenderedStudents] = useState(students);
  if (renderedStudents !== students) {
    setRenderedStudents(students);
    setOverrides({});
  }
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [liveMessage, setLiveMessage] = useState("");
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  // A ref lock closes the same-tick double-click window (state updates are
  // async, so busyIds alone can still be stale within one event loop tick).
  const busyRef = useRef<Set<string>>(new Set());

  function isUndoExpired(student: RosterStudent): boolean {
    if (!student.markedAt) return true;
    if (nowMs === null) return false;
    return (
      nowMs - Date.parse(student.markedAt) > CHECKIN_UNDO_WINDOW_SECONDS * 1_000
    );
  }

  const displayStudents: RosterStudent[] = students.map((student) => ({
    ...student,
    ...(overrides[student.studentId] ?? {}),
  }));
  const checkedCount = displayStudents.filter(
    (student) => student.checkedIn,
  ).length;
  const totalCount = displayStudents.length;
  const hasUndoable = displayStudents.some(
    (student) =>
      student.checkedIn && student.canUndo && !isUndoExpired(student),
  );

  useEffect(() => {
    if (!hasUndoable) return;
    const update = () => setNowMs(Date.now());
    const initialTick = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 1_000);
    return () => {
      window.clearTimeout(initialTick);
      window.clearInterval(timer);
    };
  }, [hasUndoable]);

  function setBusy(studentId: string, busy: boolean) {
    setBusyIds((current) =>
      busy ? [...current, studentId] : current.filter((id) => id !== studentId),
    );
  }

  function setError(studentId: string, message: string | null) {
    setErrors((current) => {
      const next = { ...current };
      if (message) next[studentId] = message;
      else delete next[studentId];
      return next;
    });
  }

  function applyOverride(studentId: string, state: LocalState | null) {
    setOverrides((current) => {
      const next = { ...current };
      if (state) next[studentId] = state;
      else delete next[studentId];
      return next;
    });
  }

  async function handleCheckIn(student: RosterStudent) {
    if (
      busyRef.current.has(student.studentId) ||
      student.checkedIn ||
      student.blockedByStaff
    ) {
      return;
    }
    busyRef.current.add(student.studentId);
    setError(student.studentId, null);
    setBusy(student.studentId, true);
    const optimisticAt = new Date().toISOString();
    applyOverride(student.studentId, {
      checkedIn: true,
      markedAt: optimisticAt,
      canUndo: true,
    });

    const formData = new FormData();
    formData.set("token", token);
    formData.set("sessionId", sessionId);
    formData.set("studentId", student.studentId);
    formData.set("kiosk", kiosk ? "1" : "");

    try {
      const result = await checkInAction(formData);
      if (result.outcome === "ok") {
        applyOverride(student.studentId, {
          checkedIn: true,
          markedAt: result.checkedInAt,
          canUndo: result.canUndo,
        });
        setLiveMessage(
          translate("checkedInAnnouncement", { name: student.name }),
        );
      } else {
        applyOverride(student.studentId, null);
        setError(
          student.studentId,
          result.outcome === "manual"
            ? translate("manualMarked", { name: student.name })
            : result.outcome === "rate"
              ? translate("rateLimited")
              : translate("failed"),
        );
      }
    } catch (error) {
      applyOverride(student.studentId, null);
      if (isRedirectError(error)) throw error;
      setError(student.studentId, translate("failed"));
    } finally {
      busyRef.current.delete(student.studentId);
      setBusy(student.studentId, false);
    }
  }

  async function handleUndo(student: RosterStudent) {
    if (busyRef.current.has(student.studentId)) return;
    busyRef.current.add(student.studentId);
    setError(student.studentId, null);
    setBusy(student.studentId, true);
    const previous = overrides[student.studentId];

    const formData = new FormData();
    formData.set("token", token);
    formData.set("sessionId", sessionId);
    formData.set("studentId", student.studentId);

    try {
      const result = await undoCheckinAction(formData);
      if (result.outcome === "undone") {
        applyOverride(student.studentId, {
          checkedIn: false,
          markedAt: null,
          canUndo: false,
        });
        setLiveMessage(translate("undoneAnnouncement", { name: student.name }));
        window.setTimeout(() => {
          buttonRefs.current[student.studentId]?.focus();
        }, 0);
      } else {
        if (previous) applyOverride(student.studentId, previous);
        setError(
          student.studentId,
          result.outcome === "not_allowed"
            ? translate("undoLocked")
            : result.outcome === "rate"
              ? translate("rateLimited")
              : translate("failed"),
        );
      }
    } catch (error) {
      if (previous) applyOverride(student.studentId, previous);
      else applyOverride(student.studentId, null);
      if (isRedirectError(error)) throw error;
      setError(student.studentId, translate("failed"));
    } finally {
      busyRef.current.delete(student.studentId);
      setBusy(student.studentId, false);
    }
  }

  const iconClass = kiosk ? "size-5" : "size-4";

  return (
    <div className={kiosk ? "flex flex-col gap-5" : "flex flex-col gap-3"}>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span
            className={
              kiosk
                ? "text-muted-foreground text-sm font-medium tabular-nums"
                : "text-muted-foreground font-medium tabular-nums"
            }
            role="status"
            aria-live="polite"
          >
            {translate("checkedInCount", {
              checked: checkedCount,
              total: totalCount,
            })}
          </span>
        </div>
        <ProgressBar
          value={totalCount > 0 ? (checkedCount / totalCount) * 100 : 0}
          tone="success"
          label={translate("checkedInCount", {
            checked: checkedCount,
            total: totalCount,
          })}
        />
      </div>

      <p
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {liveMessage}
      </p>

      <div
        className={
          kiosk
            ? "grid gap-3 sm:grid-cols-2 2xl:grid-cols-3"
            : "grid gap-2 sm:grid-cols-2"
        }
      >
        {displayStudents.map((student) => {
          const busy = busyIds.includes(student.studentId);
          const error = errors[student.studentId];
          const blocked = student.blockedByStaff;
          const checkedTime = student.markedAt
            ? formatter.dateTime(new Date(student.markedAt), {
                hour: "2-digit",
                minute: "2-digit",
              })
            : null;
          return (
            <div
              key={student.studentId}
              className="flex min-w-0 flex-col gap-1"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Button
                  ref={(node) => {
                    buttonRefs.current[student.studentId] = node;
                  }}
                  type="button"
                  aria-disabled={student.checkedIn || busy || blocked}
                  aria-busy={busy}
                  aria-label={
                    student.checkedIn
                      ? `${student.name} — ${translate("checkedIn")}`
                      : blocked
                        ? `${student.name} — ${translate("staffMarked")}`
                        : undefined
                  }
                  variant={student.checkedIn ? "secondary" : "outline"}
                  size={kiosk ? "lg" : "sm"}
                  onClick={() => handleCheckIn(student)}
                  className={`h-auto min-w-0 flex-1 justify-start gap-2 rounded-xl border text-start whitespace-normal transition-colors ${
                    kiosk
                      ? "px-4 py-4 text-base sm:text-lg"
                      : "px-3 py-2.5 text-sm"
                  } ${
                    student.checkedIn
                      ? "bg-success/15 border-success/30 text-success-text cursor-default"
                      : blocked
                        ? "bg-muted/40 text-muted-foreground cursor-not-allowed"
                        : busy
                          ? "cursor-wait"
                          : "hover:bg-accent hover:border-primary/40"
                  }`}
                >
                  {busy ? (
                    <Loader2
                      className={`${iconClass} animate-spin`}
                      aria-hidden="true"
                    />
                  ) : student.checkedIn ? (
                    <CheckCircle2 className={iconClass} aria-hidden="true" />
                  ) : (
                    <UserRound className={iconClass} aria-hidden="true" />
                  )}
                  <span dir="auto" className="min-w-0 break-words">
                    {student.name}
                  </span>
                  {student.checkedIn ? (
                    <span
                      className={
                        kiosk
                          ? "text-muted-foreground ms-auto text-sm font-normal tabular-nums"
                          : "text-muted-foreground ms-auto text-xs font-normal tabular-nums"
                      }
                    >
                      {checkedTime
                        ? translate("checkedInAt", { time: checkedTime })
                        : translate("checkedIn")}
                    </span>
                  ) : blocked ? (
                    <span
                      className={
                        kiosk
                          ? "text-muted-foreground ms-auto text-sm font-normal"
                          : "text-muted-foreground ms-auto text-xs font-normal"
                      }
                    >
                      {translate("staffMarked")}
                    </span>
                  ) : null}
                </Button>
                {student.checkedIn &&
                student.canUndo &&
                !isUndoExpired(student) ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size={kiosk ? "default" : "sm"}
                    disabled={busy}
                    aria-label={translate("undoAria", {
                      name: student.name,
                    })}
                    onClick={() => handleUndo(student)}
                    className={
                      kiosk ? "h-10 gap-1.5 px-4 text-base" : "gap-1.5"
                    }
                  >
                    <RotateCcw
                      className={kiosk ? "size-4" : "size-3.5"}
                      aria-hidden="true"
                    />
                    {translate("undo")}
                  </Button>
                ) : null}
              </div>
              {error ? (
                <p
                  className={
                    kiosk
                      ? "text-destructive-text max-w-xs text-sm"
                      : "text-destructive-text max-w-xs text-xs"
                  }
                  role="alert"
                >
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
        {displayStudents.length === 0 ? (
          <p
            className={
              kiosk
                ? "text-muted-foreground col-span-full text-base"
                : "text-muted-foreground col-span-full text-sm"
            }
          >
            {translate("noStudents")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
