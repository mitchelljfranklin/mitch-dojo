import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  Plus,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { SectionCard } from "@/components/section-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { ensureUpcomingSessions, getWeeklySchedule } from "@/lib/db/sessions";
import { WEEKDAY_ORDER } from "@/lib/schemas/course";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Classes.schedule");
  return { title: translate("metaTitle") };
}

type ScheduleSlot = {
  startTime: string;
  endTime: string;
  courseId: string;
  courseName: string;
  locationName: string;
  trainerName: string | null;
  isActive: boolean;
};

function formatTime(
  time: string,
  formatter: Awaited<ReturnType<typeof getFormatter>>,
): string {
  const [hours, minutes] = time.split(":").map(Number);
  return formatter.dateTime(
    new Date(Date.UTC(2000, 0, 1, hours ?? 0, minutes ?? 0)),
    { hour: "numeric", minute: "2-digit", timeZone: "UTC" },
  );
}

export default async function SchedulePage() {
  const user = await requirePermission(PERMISSIONS.CLASSES_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.CLASSES_EDIT);
  const canViewAttendance = hasPermission(
    user.permissions,
    PERMISSIONS.ATTENDANCE_VIEW,
  );
  const translate = await getTranslations("Classes.schedule");
  const translateClasses = await getTranslations("Classes");
  const formatter = await getFormatter();
  // Generate upcoming sessions on view too (idempotent) so the schedule and
  // check-in always have concrete rows to attach to. The scheduler also runs
  // this every tick, so a dojo that never opens a course page still gets them.
  await ensureUpcomingSessions();
  const slots = await getWeeklySchedule();

  const byWeekday = new Map<number, ScheduleSlot[]>();
  for (const slot of slots) {
    const list = byWeekday.get(slot.weekday) ?? [];
    list.push(slot);
    byWeekday.set(slot.weekday, list);
  }

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateClasses("title"), href: "/classes" },
          { label: translate("title") },
        ]}
      />
      <PageHeader
        icon={CalendarDays}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <Button asChild variant="outline">
            <Link href="/classes">
              <GraduationCap aria-hidden="true" className="size-4" />
              {translateClasses("actions.viewCourses")}
            </Link>
          </Button>
        }
      />

      {slots.length === 0 ? (
        <EmptyState
          icon="classes"
          title={translate("emptyTitle")}
          description={translate("emptyDescription")}
          action={
            canEdit ? (
              <Button asChild>
                <Link href="/classes/new">
                  <Plus aria-hidden="true" className="size-4" />
                  {translateClasses("actions.new")}
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {WEEKDAY_ORDER.map((weekday) => {
            const daySlots = (byWeekday.get(weekday) ?? []).sort((a, b) =>
              a.startTime.localeCompare(b.startTime),
            );
            return (
              <SectionCard
                key={weekday}
                className="flex h-full flex-col"
                flush={daySlots.length === 0}
                title={translateClasses(`weekdays.${weekday}`)}
                description={
                  daySlots.length === 0
                    ? translate("noClasses")
                    : translate("classCount", { count: daySlots.length })
                }
              >
                {daySlots.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {daySlots.map((slot) => (
                      <Link
                        key={`${slot.courseId}-${slot.startTime}`}
                        href={`/classes/${slot.courseId}`}
                        className={`hover:bg-accent/40 focus-visible:ring-ring/50 rounded-lg border p-3 transition-colors focus-visible:ring-2 focus-visible:outline-none ${
                          slot.isActive ? "" : "opacity-60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-medium">
                            {formatTime(slot.startTime, formatter)}–
                            {formatTime(slot.endTime, formatter)}
                          </span>
                          {slot.isActive ? null : (
                            <Badge variant="outline" className="text-xs">
                              {translate("inactive")}
                            </Badge>
                          )}
                        </div>
                        <p
                          className="mt-1 truncate text-sm font-medium"
                          dir="auto"
                        >
                          {slot.courseName}
                        </p>
                        <p
                          className="text-muted-foreground truncate text-xs"
                          dir="auto"
                        >
                          {slot.locationName}
                          {slot.trainerName ? ` · ${slot.trainerName}` : ""}
                        </p>
                      </Link>
                    ))}
                  </div>
                ) : null}
              </SectionCard>
            );
          })}
        </div>
      )}

      {slots.length > 0 ? (
        <SectionCard
          title={translate("actionsTitle")}
          description={translate("actionsHint")}
        >
          <div className="flex flex-wrap items-center gap-2">
            {canEdit ? (
              <Button asChild size="sm">
                <Link href="/classes/new">
                  <Plus aria-hidden="true" className="size-4" />
                  {translateClasses("actions.new")}
                </Link>
              </Button>
            ) : null}
            <Button asChild size="sm" variant="outline">
              <Link href="/classes">
                <GraduationCap aria-hidden="true" className="size-4" />
                {translateClasses("actions.viewCourses")}
              </Link>
            </Button>
            {canViewAttendance ? (
              <Button asChild size="sm" variant="outline">
                <Link href="/attendance">
                  <ClipboardCheck aria-hidden="true" className="size-4" />
                  {translate("viewAttendance")}
                </Link>
              </Button>
            ) : null}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}
