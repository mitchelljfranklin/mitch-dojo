import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  ClipboardCheck,
  GraduationCap,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/section-card";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SubmitButton } from "@/components/ui/submit-button";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import {
  deleteCourseAction,
  setSessionStatusAction,
} from "@/lib/actions/courses";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getCourse } from "@/lib/db/courses";
import { ensureUpcomingSessions, listSessions } from "@/lib/db/sessions";
import { getAttendanceCountsBySession } from "@/lib/db/attendance";
import { todayCalendarDateUtc } from "@/lib/calendar-date";

export const dynamic = "force-dynamic";

type CourseDetailPageProps = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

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
  const canEdit = hasPermission(user.permissions, PERMISSIONS.CLASSES_EDIT);

  const { courseId } = await params;
  const query = await searchParams;
  const course = await getCourse(courseId);
  if (!course) {
    notFound();
  }

  await ensureUpcomingSessions();
  const today = todayCalendarDateUtc();
  const upcoming = await listSessions({
    courseId: course.id,
    fromDate: today,
    pageSize: 12,
  });
  const attendanceCounts = await getAttendanceCountsBySession(
    upcoming.sessions.map((session) => session.id),
  );
  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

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
                <Link href={`/classes/${course.id}/edit`}>
                  <Pencil aria-hidden="true" className="size-4" />
                  {translateDetail("edit")}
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
        <SectionCard
          className="lg:col-span-2"
          title={translateDetail("upcomingTitle")}
          description={translateDetail("upcomingDescription")}
        >
          {upcoming.sessions.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {translateDetail("noUpcoming")}
            </p>
          ) : (
            <div className="divide-border flex flex-col divide-y rounded-lg border">
              {upcoming.sessions.map((session) => {
                const counts = attendanceCounts.get(session.id) ?? {
                  total: 0,
                  trained: 0,
                };
                const isCancelled = session.status === "CANCELLED";
                return (
                  <div
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium tabular-nums">
                        {formatDay(session.date)} ·{" "}
                        <span className="font-mono text-xs">
                          {session.startTime}–{session.endTime}
                        </span>
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {session.locationName}
                        {counts.total > 0
                          ? ` · ${translateDetail("attended", {
                              trained: counts.trained,
                              total: counts.total,
                            })}`
                          : ""}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="secondary"
                        className={
                          isCancelled
                            ? "bg-muted text-muted-foreground text-xs"
                            : "bg-info/10 text-info-text text-xs"
                        }
                      >
                        {isCancelled
                          ? translateDetail("cancelled")
                          : translateDetail("scheduled")}
                      </Badge>
                      {canViewAttendance ? (
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/sessions/${session.id}`}>
                            <ClipboardCheck
                              aria-hidden="true"
                              className="size-4"
                            />
                            {translateDetail("attendance")}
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
                              <Button type="button" size="sm" variant="outline">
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
        >
          {course.trainingTimes.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {translateDetail("noWeekly")}
            </p>
          ) : (
            <div className="divide-border flex flex-col divide-y rounded-lg border">
              {course.trainingTimes.map((slot) => (
                <div
                  key={slot.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                >
                  <span className="font-medium">
                    {translate(`weekdays.${slot.weekday}`)}
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    {!slot.trialBookable ? (
                      <Badge variant="outline">
                        {translateDetail("notTrial")}
                      </Badge>
                    ) : null}
                    <span className="text-muted-foreground font-mono text-xs">
                      {slot.startTime} – {slot.endTime}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
