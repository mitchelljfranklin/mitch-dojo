import { Download } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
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
    <article className="flex flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {summary ? (
            <p className="text-muted-foreground text-sm">{summary}</p>
          ) : null}
        </div>
        {showDownload ? (
          <Button asChild size="sm" variant="outline">
            <a href={calendarHref} download>
              <Download className="size-4" aria-hidden />
              {translate("download")}
            </a>
          </Button>
        ) : null}
      </header>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            {translate("weeklyTitle")}
          </h2>
          <p className="text-muted-foreground text-sm">
            {translate("weeklyHint")}
          </p>
        </div>

        {days.length === 0 ? (
          <p className="rounded-md border p-6 text-sm">{emptyReason}</p>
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
                        <span>{slot.courseName}</span>
                        <span className="text-muted-foreground">
                          {slot.disciplineName}
                        </span>
                      </div>
                      <span className="text-muted-foreground text-xs">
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
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            {translate("upcomingTitle")}
          </h2>
          <p className="text-muted-foreground text-sm">
            {translate("upcomingHint")}
          </p>
        </div>

        {schedule.upcoming.length === 0 ? (
          <p className="rounded-md border p-6 text-sm">
            {translate("emptyUpcoming")}
          </p>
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
                  <span>{session.courseName}</span>
                </div>
                <span className="text-muted-foreground text-xs">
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
      </section>
    </article>
  );
}
