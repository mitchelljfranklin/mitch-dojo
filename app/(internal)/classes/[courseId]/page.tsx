import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  ClipboardCheck,
  GraduationCap,
  ListChecks,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserRound,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { SectionCard } from "@/components/section-card";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SubmitButton } from "@/components/ui/submit-button";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { EmptyState } from "@/components/empty-state";
import { InfoCallout } from "@/components/info-callout";
import { ProgressBar } from "@/components/progress-bar";
import { FlashToast } from "@/components/flash-toast";
import {
  deleteCourseAction,
  setSessionStatusAction,
} from "@/lib/actions/courses";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getCourse, getCourseRosterSnapshot } from "@/lib/db/courses";
import { ensureUpcomingSessions, listSessions } from "@/lib/db/sessions";
import { todayCalendarDateUtc } from "@/lib/calendar-date";
import { cn } from "@/lib/utils";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

type CourseDetailPageProps = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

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

export default async function CourseDetailPage({
  params,
  searchParams,
}: CourseDetailPageProps) {
  const user = await requirePermission(PERMISSIONS.CLASSES_VIEW);
  const translate = await getTranslations("Classes");
  const translateDetail = await getTranslations("Classes.detail");
  const formatter = await getFormatter();
  const canViewAttendance = hasPermission(
    user.permissions,
    PERMISSIONS.ATTENDANCE_VIEW,
  );
  const canMarkAttendance =
    canViewAttendance &&
    hasPermission(user.permissions, PERMISSIONS.ATTENDANCE_MARK);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.CLASSES_EDIT);
  const canViewStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const canViewTrainers = hasPermission(
    user.permissions,
    PERMISSIONS.CLASSES_VIEW,
  );

  const { courseId } = await params;
  const query = normalizeSearchParams(await searchParams);
  const course = await getCourse(courseId);
  if (!course) {
    notFound();
  }

  await ensureUpcomingSessions();
  const today = todayCalendarDateUtc();
  const [upcoming, roster] = await Promise.all([
    listSessions({
      courseId: course.id,
      fromDate: today,
      pageSize: 12,
    }),
    getCourseRosterSnapshot(course.locationId, course.disciplineId),
  ]);

  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const cadence =
    course.trainingTimes.length === 0
      ? translateDetail("cadenceEmpty")
      : course.trainingTimes
          .map(
            (slot) =>
              `${translate(`weekdays.${slot.weekday}`)} ${formatTime(slot.startTime, formatter)}`,
          )
          .join(" · ");
  const trialBookableCount = course.trainingTimes.filter(
    (slot) => slot.trialBookable,
  ).length;
  const cancelledUpcoming = upcoming.sessions.filter(
    (session) => session.status === "CANCELLED",
  ).length;
  const editsHref = `/classes/${course.id}/edit#weekly-times`;
  const allSessionsHref = `/attendance?courseId=${course.id}`;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translate("title"), href: "/classes" },
          { label: course.name },
        ]}
      />
      {query.created ? (
        <FlashToast variant="success" message={translateDetail("created")} />
      ) : null}
      {query.courseError ? (
        <FlashToast variant="error" message={query.courseError} />
      ) : null}

      <PageHeader
        icon={GraduationCap}
        title={course.name}
        description={course.description ?? undefined}
        meta={
          <>
            <Badge variant="outline">{course.discipline.name}</Badge>
            <Badge variant="outline">{course.location.name}</Badge>
            {course.trainer ? (
              <Badge variant="secondary">{course.trainer.name}</Badge>
            ) : (
              <span className="text-muted-foreground text-xs">
                {translateDetail("noTrainer")}
              </span>
            )}
            <Badge
              variant="secondary"
              className="bg-info/10 text-info-text text-xs"
            >
              {cadence}
            </Badge>
            {course.isActive ? null : (
              <Badge
                variant="secondary"
                className="bg-muted text-muted-foreground"
              >
                {translateDetail("inactive")}
              </Badge>
            )}
          </>
        }
        actions={
          canEdit ? (
            <>
              <Button asChild variant="outline">
                <Link href={editsHref}>
                  <Pencil aria-hidden="true" className="size-4" />
                  {translateDetail("edit")}
                </Link>
              </Button>
              <Button asChild>
                <Link href={editsHref}>
                  <Plus aria-hidden="true" className="size-4" />
                  {translateDetail("addTrainingSlot")}
                </Link>
              </Button>
              <form
                id={`delete-course-${course.id}`}
                action={deleteCourseAction}
              >
                <input type="hidden" name="courseId" value={course.id} />
                <ConfirmDialog
                  title={translateDetail("deleteTitle")}
                  description={translateDetail("deleteDescription", {
                    name: course.name,
                  })}
                  confirmLabel={translateDetail("deleteConfirm")}
                  formId={`delete-course-${course.id}`}
                >
                  <Button type="button" variant="destructive">
                    <Trash2 aria-hidden="true" className="size-4" />
                    {translateDetail("delete")}
                  </Button>
                </ConfirmDialog>
              </form>
            </>
          ) : undefined
        }
      />

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <SectionCard
            title={translateDetail("upcomingTitle")}
            description={translateDetail("upcomingDescription")}
            actions={
              canViewAttendance ? (
                <Button asChild size="sm" variant="outline">
                  <Link href={allSessionsHref}>
                    <ListChecks aria-hidden="true" className="size-4" />
                    {translateDetail("allSessions")}
                  </Link>
                </Button>
              ) : undefined
            }
          >
            {upcoming.sessions.length === 0 ? (
              <EmptyState
                icon="sessions"
                title={translateDetail("noUpcoming")}
                description=""
                compact
              />
            ) : (
              <div className="divide-border flex flex-col divide-y rounded-lg border">
                {upcoming.sessions.map((session) => {
                  const isCancelled = session.status === "CANCELLED";
                  const eligible = session.eligible;
                  const progressPercent =
                    eligible > 0
                      ? Math.min(
                          100,
                          Math.round((session.marked / eligible) * 100),
                        )
                      : session.marked > 0
                        ? 100
                        : 0;
                  return (
                    <div
                      key={session.id}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-3 p-3 text-sm",
                        isCancelled && "bg-muted/30",
                      )}
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="font-medium tabular-nums">
                          {formatDay(session.date)} ·{" "}
                          <span className="font-mono text-xs">
                            {formatTime(session.startTime, formatter)}–
                            {formatTime(session.endTime, formatter)}
                          </span>
                        </span>
                        <span
                          className="text-muted-foreground text-xs"
                          dir="auto"
                        >
                          {session.locationName}
                          {session.trainerName
                            ? ` · ${session.trainerName}`
                            : ""}
                        </span>
                        {isCancelled ? (
                          <span
                            className="text-destructive-text text-xs"
                            dir="auto"
                          >
                            {session.cancelledByBreakName
                              ? translateDetail("sessionCancelledByBreak", {
                                  name: session.cancelledByBreakName,
                                })
                              : translateDetail("sessionCancelled")}
                          </span>
                        ) : (
                          <div className="flex max-w-sm flex-col gap-1">
                            <ProgressBar
                              value={progressPercent}
                              tone={session.marked > 0 ? "success" : "info"}
                              label={translateDetail("sessionProgressAria", {
                                marked: session.marked,
                                eligible,
                              })}
                            />
                            <span className="text-muted-foreground text-xs tabular-nums">
                              {eligible > 0
                                ? translateDetail("sessionProgress", {
                                    marked: session.marked,
                                    eligible,
                                    trained: session.trained,
                                  })
                                : translateDetail("sessionNoRoster")}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="secondary"
                          className={
                            isCancelled
                              ? "bg-muted text-muted-foreground text-xs"
                              : session.marked > 0
                                ? "bg-success/10 text-success-text text-xs"
                                : "bg-info/10 text-info-text text-xs"
                          }
                        >
                          {isCancelled
                            ? translateDetail("cancelled")
                            : session.marked > 0
                              ? translateDetail("markedBadge", {
                                  marked: session.marked,
                                  eligible,
                                })
                              : translateDetail("notMarked")}
                        </Badge>
                        {canViewAttendance && !isCancelled ? (
                          <Button
                            asChild
                            size="sm"
                            variant={
                              canMarkAttendance && session.marked === 0
                                ? "default"
                                : "outline"
                            }
                          >
                            <Link href={`/sessions/${session.id}`}>
                              <ClipboardCheck
                                aria-hidden="true"
                                className="size-4"
                              />
                              {canMarkAttendance
                                ? translateDetail("markAttendance")
                                : translateDetail("attendance")}
                            </Link>
                          </Button>
                        ) : null}
                        {canEdit ? (
                          isCancelled ? (
                            <form action={setSessionStatusAction}>
                              <input
                                type="hidden"
                                name="sessionId"
                                value={session.id}
                              />
                              <input
                                type="hidden"
                                name="courseId"
                                value={course.id}
                              />
                              <input
                                type="hidden"
                                name="status"
                                value="SCHEDULED"
                              />
                              <SubmitButton
                                type="submit"
                                size="sm"
                                variant="secondary"
                                icon={
                                  <RotateCcw
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                }
                              >
                                {translateDetail("restore")}
                              </SubmitButton>
                            </form>
                          ) : (
                            <form
                              id={`cancel-session-${session.id}`}
                              action={setSessionStatusAction}
                            >
                              <input
                                type="hidden"
                                name="sessionId"
                                value={session.id}
                              />
                              <input
                                type="hidden"
                                name="courseId"
                                value={course.id}
                              />
                              <input
                                type="hidden"
                                name="status"
                                value="CANCELLED"
                              />
                              <ConfirmDialog
                                title={translateDetail("cancelTitle")}
                                description={translateDetail(
                                  "cancelDescription",
                                  {
                                    date: formatDay(session.date),
                                  },
                                )}
                                confirmLabel={translateDetail("cancel")}
                                formId={`cancel-session-${session.id}`}
                              >
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                >
                                  <X aria-hidden="true" className="size-4" />
                                  {translateDetail("cancel")}
                                </Button>
                              </ConfirmDialog>
                            </form>
                          )
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title={translateDetail("weeklyTitle")}
            description={translateDetail("weeklyDescription")}
            actions={
              canEdit ? (
                <Button asChild size="sm" variant="outline">
                  <Link href={editsHref}>
                    <Pencil aria-hidden="true" className="size-4" />
                    {translateDetail("edit")}
                  </Link>
                </Button>
              ) : undefined
            }
          >
            {course.trainingTimes.length === 0 ? (
              <EmptyState
                icon="classes"
                title={translateDetail("noWeekly")}
                description=""
                action={
                  canEdit ? (
                    <Button asChild>
                      <Link href={editsHref}>
                        <Plus aria-hidden="true" className="size-4" />
                        {translateDetail("addTrainingSlot")}
                      </Link>
                    </Button>
                  ) : undefined
                }
                compact
              />
            ) : (
              <>
                <InfoCallout
                  tone={
                    course.trainingTimes.length === 0 ||
                    (upcoming.sessions.length > 0 && cancelledUpcoming > 0)
                      ? "warning"
                      : "info"
                  }
                  title={translateDetail("scheduleHealthTitle")}
                >
                  {translateDetail("scheduleHealth", {
                    slots: course.trainingTimes.length,
                    bookable: trialBookableCount,
                    upcoming: upcoming.sessions.length,
                    cancelled: cancelledUpcoming,
                  })}
                </InfoCallout>
                <div className="divide-border mt-4 flex flex-col divide-y rounded-lg border">
                  {course.trainingTimes.map((slot) => (
                    <div
                      key={slot.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="font-medium">
                          {translate(`weekdays.${slot.weekday}`)} ·{" "}
                          <span className="font-mono text-xs">
                            {formatTime(slot.startTime, formatter)} –{" "}
                            {formatTime(slot.endTime, formatter)}
                          </span>
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {course.location.name}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="secondary"
                          className={
                            slot.trialBookable
                              ? "bg-info/10 text-info-text text-xs"
                              : "bg-muted text-muted-foreground text-xs"
                          }
                        >
                          {slot.trialBookable
                            ? translateDetail("trialBookable")
                            : translateDetail("notTrial")}
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {slot.capacity !== null
                            ? translateDetail("capacityValue", {
                                count: slot.capacity,
                              })
                            : translateDetail("capacityUnlimited")}
                        </Badge>
                        {canEdit ? (
                          <Button asChild size="sm" variant="outline">
                            <Link href={editsHref}>
                              <Pencil aria-hidden="true" className="size-4" />
                              {translateDetail("edit")}
                            </Link>
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </SectionCard>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <SectionCard
            title={translateDetail("rosterTitle")}
            description={translateDetail("rosterDescription", {
              count: roster.totalCount,
            })}
          >
            {course.trainingTimes.length === 0 ? (
              <InfoCallout tone="warning">
                {translateDetail("rosterNoTimes")}
              </InfoCallout>
            ) : null}
            {roster.students.length === 0 ? (
              <EmptyState
                icon="students"
                title={translateDetail("rosterEmpty")}
                description=""
                compact
              />
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {roster.students.map((student) => (
                  <li key={student.id} className="flex items-center gap-2">
                    <UserRound
                      aria-hidden="true"
                      className="text-muted-foreground size-4 shrink-0"
                    />
                    {canViewStudents ? (
                      <UiLink href={`/students/${student.id}`} dir="auto">
                        {student.firstName} {student.lastName}
                      </UiLink>
                    ) : (
                      <span dir="auto">
                        {student.firstName} {student.lastName}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {roster.totalCount > roster.students.length ? (
              <p className="text-muted-foreground mt-3 text-xs">
                {translateDetail("rosterMore", {
                  count: roster.totalCount - roster.students.length,
                })}
              </p>
            ) : null}
          </SectionCard>

          <SectionCard title={translateDetail("trainerTitle")}>
            {course.trainer ? (
              <div className="flex flex-col gap-1 text-sm">
                <div className="flex items-center gap-2 font-medium">
                  <UserRound
                    aria-hidden="true"
                    className="text-muted-foreground size-4"
                  />
                  <span dir="auto">{course.trainer.name}</span>
                </div>
                {course.trainer.email ? (
                  <a
                    href={`mailto:${course.trainer.email}`}
                    className="text-muted-foreground text-xs hover:underline"
                  >
                    {course.trainer.email}
                  </a>
                ) : null}
                {course.trainer.phone ? (
                  <a
                    href={`tel:${course.trainer.phone}`}
                    className="text-muted-foreground text-xs hover:underline"
                  >
                    {course.trainer.phone}
                  </a>
                ) : null}
                {canViewTrainers ? (
                  <UiLink href="/trainers" className="mt-1 text-xs">
                    {translateDetail("viewTrainers")}
                  </UiLink>
                ) : null}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                {translateDetail("noTrainer")}
              </p>
            )}
          </SectionCard>

          <SectionCard title={translateDetail("locationTitle")}>
            <div className="flex flex-col gap-1 text-sm">
              <div className="flex items-center gap-2 font-medium">
                <MapPin
                  aria-hidden="true"
                  className="text-muted-foreground size-4"
                />
                <span dir="auto">{course.location.name}</span>
              </div>
              {course.location.address ? (
                <p
                  className="text-muted-foreground text-xs whitespace-pre-wrap"
                  dir="auto"
                >
                  {course.location.address}
                </p>
              ) : null}
              {course.location.phone ? (
                <a
                  href={`tel:${course.location.phone}`}
                  className="text-muted-foreground text-xs hover:underline"
                >
                  {course.location.phone}
                </a>
              ) : null}
              {course.location.email ? (
                <a
                  href={`mailto:${course.location.email}`}
                  className="text-muted-foreground text-xs hover:underline"
                >
                  {course.location.email}
                </a>
              ) : null}
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
