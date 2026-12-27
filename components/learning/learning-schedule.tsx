import { CalendarDays, Download } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { EmptyState } from "@/components/empty-state";
import type { LearnerSchedule } from "@/lib/db/schedule";
import { groupSlotsByWeekday } from "@/lib/learning/schedule";

// Shared by the learner schedule page and the staff preview. The timetable is
// derived from the learner's disciplines + locations, so it always reflects the
// current course schedule.
export async function LearningScheduleView({
  title,
  summary,
  schedule,
  showDownload = true,
  calendarHref = "/api/learn/calendar",
}: {
  title: string;
  summary: string | null;
  schedule: LearnerSchedule;
  showDownload?: boolean;
  calendarHref?: string;
}) {
  const translate = await getTranslations("LearningUI.schedule");
  const formatter = await getFormatter();
  const days = groupSlotsByWeekday(schedule.weekly);

  const emptyReason = schedule.hasClassScope
    ? translate("emptyWeekly")
    : translate("notLinked");

  return (
    <article className="flex flex-col gap-6">
      <PageHeader
        icon={CalendarDays}
        title={title}
        description={summary ?? undefined}
        actions={
          showDownload ? (
            <Button asChild size="sm" variant="outline">
              <a href={calendarHref} download>
                <Download className="size-4" aria-hidden />
                {translate("download")}
              </a>
            </Button>
          ) : undefined
        }
      />

      <SectionCard
        title={translate("weeklyTitle")}
        description={translate("weeklyHint")}
      >
        {days.length === 0 ? (
          <EmptyState
            icon="classes"
            title={emptyReason}
            description=""
            compact
          />
        ) : (
          <ul className="flex flex-col gap-4">
            {days.map((day) => (
              <li key={day.weekday}>
                <h3 className="text-sm font-semibold">
                  {translate(`weekdays.${day.weekday}`)}
                </h3>
                <ul className="mt-1 divide-y rounded-md border">
                  {day.slots.map((slot) => (
                    <li
                      key={slot.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-medium tabular-nums">
                          {slot.startTime}–{slot.endTime}
                        </span>
                        <span dir="auto">{slot.courseName}</span>
                        <span className="text-muted-foreground" dir="auto">
                          {slot.disciplineName}
                        </span>
                      </div>
                      <span
                        className="text-muted-foreground text-xs"
                        dir="auto"
                      >
                        {slot.locationName}
                        {slot.trainerName
                          ? ` · ${translate("withTrainer", {
                              name: slot.trainerName,
                            })}`
                          : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title={translate("upcomingTitle")}
        description={translate("upcomingHint")}
      >
        {schedule.upcoming.length === 0 ? (
          <EmptyState
            icon="sessions"
            title={translate("emptyUpcoming")}
            description=""
            compact
          />
        ) : (
          <ul className="divide-y rounded-md border">
            {schedule.upcoming.map((session) => (
              <li
                key={session.id}
                className="flex flex-wrap items-baseline justify-between gap-2 p-3 text-sm"
              >
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-medium">
                    {formatter.dateTime(session.date, {
                      weekday: "short",
                      day: "2-digit",
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </span>
                  <span className="tabular-nums">
                    {session.startTime}–{session.endTime}
                  </span>
                  <span dir="auto">{session.courseName}</span>
                </div>
                <span className="text-muted-foreground text-xs" dir="auto">
                  {session.locationName}
                  {session.trainerName
                    ? ` · ${translate("withTrainer", {
                        name: session.trainerName,
                      })}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </article>
  );
}
