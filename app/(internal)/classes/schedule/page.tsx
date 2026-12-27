import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Link as UiLink } from "@/components/ui/link";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { ensureUpcomingSessions, getWeeklySchedule } from "@/lib/db/sessions";
import { WEEKDAY_ORDER } from "@/lib/schemas/course";
import { CalendarDays } from "lucide-react";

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
              <UiLink href="/classes/new">
                {translateClasses("actions.createCourse")}
              </UiLink>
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
              <Card key={weekday} className="flex flex-col">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    {translateClasses(`weekdays.${weekday}`)}
                  </CardTitle>
                  <p className="text-muted-foreground text-xs">
                    {daySlots.length === 0
                      ? translate("noClasses")
                      : translate("classCount", { count: daySlots.length })}
                  </p>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-2">
                  {daySlots.map((slot) => (
                    <Link
                      key={`${slot.courseId}-${slot.startTime}`}
                      href={`/classes/${slot.courseId}`}
                      className={`hover:bg-accent/40 rounded-md border p-2 transition-colors ${
                        slot.isActive ? "" : "opacity-60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-medium">
                          {formatTime(slot.startTime, formatter)}–
                          {formatTime(slot.endTime, formatter)}
                        </span>
                        {slot.isActive ? null : (
                          <Badge variant="outline" className="text-[10px]">
                            {translate("inactive")}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 truncate text-sm font-medium">
                        {slot.courseName}
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        {slot.locationName}
                        {slot.trainerName ? ` · ${slot.trainerName}` : ""}
                      </p>
                    </Link>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
