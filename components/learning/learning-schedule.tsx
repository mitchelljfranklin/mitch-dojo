import { CalendarDays, Download, UserRound } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { EmptyState } from "@/components/empty-state";
import type {
  LearnerSchedule,
  LearnerScheduleContext,
} from "@/lib/db/schedule";
import { groupSlotsByWeekday } from "@/lib/learning/schedule";
import { cn } from "@/lib/utils";

// Shared by the learner schedule page and the staff preview. The timetable is
// derived from the learner's disciplines + locations, so it always reflects the
// current course schedule.
export async function LearningScheduleView({
  title,
  summary,
  schedule,
  context,
  showDownload = true,
  calendarHref = "/api/learn/calendar",
  embedded = false,
}: {
  title: string;
  summary: string | null;
  schedule: LearnerSchedule;
  context?: LearnerScheduleContext | null;
  showDownload?: boolean;
  calendarHref?: string;
  embedded?: boolean;
}) {
  const translate = await getTranslations("LearningUI.schedule");
  const formatter = await getFormatter();
  const days = groupSlotsByWeekday(schedule.weekly);

  const contextLine = context
    ? context.disciplineNames.length > 0 && context.locationNames.length > 0
      ? translate("contextLine", {
          name: context.studentName,
          disciplines: context.disciplineNames.join(", "),
          locations: context.locationNames.join(", "),
        })
      : translate("contextNameOnly", { name: context.studentName })
    : null;

  return (
    <article className="flex flex-col gap-6">
      {embedded ? (
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold tracking-tight" dir="auto">
            {title}
          </h2>
          {summary ? (
            <p className="text-muted-foreground text-sm" dir="auto">
              {summary}
            </p>
          ) : null}
          {showDownload ? (
            <div>
              <Button asChild size="sm" variant="outline">
                <a href={calendarHref} download>
                  <Download className="size-4" aria-hidden />
                  {translate("download")}
                </a>
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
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
      )}

      {contextLine ? (
        <p
          className="bg-muted/40 -mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
          dir="auto"
        >
          <UserRound
            className="text-muted-foreground size-4 shrink-0"
            aria-hidden="true"
          />
          {contextLine}
        </p>
      ) : null}

      {!schedule.hasClassScope ? (
        <SectionCard title={translate("notLinkedTitle")}>
          <EmptyState
            icon="classes"
            title={translate("notLinked")}
            description={translate("notLinkedGuidance")}
            compact
          />
        </SectionCard>
      ) : (
        <>
          <SectionCard
            title={translate("weeklyTitle")}
            description={translate("weeklyHint")}
          >
            {days.length === 0 ? (
              <EmptyState
                icon="classes"
                title={translate("emptyWeekly")}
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
                {schedule.upcoming.map((session) => {
                  const cancelled = session.status === "CANCELLED";
                  return (
                    <li
                      key={session.id}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-2 p-3 text-sm",
                        cancelled && "text-muted-foreground",
                      )}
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
                        <span
                          dir="auto"
                          className={cn(cancelled && "line-through")}
                        >
                          {session.courseName}
                        </span>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "text-xs font-normal",
                            cancelled
                              ? "bg-muted text-muted-foreground"
                              : "bg-info/10 text-info-text",
                          )}
                        >
                          {cancelled
                            ? translate("statusCancelled")
                            : translate("statusScheduled")}
                        </Badge>
                      </div>
                      <span
                        className="text-muted-foreground text-xs"
                        dir="auto"
                      >
                        {session.locationName}
                        {session.trainerName
                          ? ` · ${translate("withTrainer", {
                              name: session.trainerName,
                            })}`
                          : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </article>
  );
}
