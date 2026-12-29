import type { ReactNode } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { CalendarDays } from "lucide-react";

import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import type { getStudentBeltProgress } from "@/lib/db/belts";
import type {
  getPortalNextGradingEvent,
  getPortalUpcomingSessions,
} from "@/lib/db/portal";

type PortalUpcomingSession = Awaited<
  ReturnType<typeof getPortalUpcomingSessions>
>[number];
type PortalBeltProgress = Awaited<ReturnType<typeof getStudentBeltProgress>>;
type PortalNextGrading = Awaited<ReturnType<typeof getPortalNextGradingEvent>>;

export async function PortalNextClassCard({
  nextClass,
  actions,
}: {
  nextClass: PortalUpcomingSession | null;
  actions?: ReactNode;
}) {
  const translate = await getTranslations("Portal");
  const formatter = await getFormatter();
  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const formatWeekday = (value: Date) =>
    formatter.dateTime(value, { weekday: "short", timeZone: "UTC" });

  return (
    <SectionCard
      id="next-class"
      title={translate("nextClass.title")}
      description={nextClass ? translate("nextClass.description") : undefined}
      actions={actions}
    >
      {nextClass ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-lg font-semibold" dir="auto">
            {nextClass.courseName}
          </h3>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <CalendarDays
              className="text-muted-foreground size-4 shrink-0"
              aria-hidden="true"
            />
            <span className="font-medium tabular-nums">
              {formatWeekday(nextClass.date)} {formatDay(nextClass.date)} ·{" "}
              {nextClass.startTime}–{nextClass.endTime}
            </span>
          </p>
          <p className="text-muted-foreground text-sm" dir="auto">
            {nextClass.locationName}
            {nextClass.trainerName ? ` · ${nextClass.trainerName}` : ""}
          </p>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          {translate("nextClass.none")}
        </p>
      )}
    </SectionCard>
  );
}

export async function PortalProgressCard({
  beltProgress,
  nextGrading,
  totalClasses,
}: {
  beltProgress: PortalBeltProgress;
  nextGrading: PortalNextGrading;
  totalClasses: number;
}) {
  const translate = await getTranslations("Portal");
  const formatter = await getFormatter();
  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <SectionCard
      id="progress"
      title={translate("progress.title")}
      description={translate("progress.classes", { count: totalClasses })}
    >
      <div className="flex flex-col gap-3">
        {beltProgress.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {translate("progress.none")}
          </p>
        ) : (
          beltProgress.map((progress) => {
            const atMaxRank =
              Boolean(progress.currentBeltName) && !progress.nextBeltName;
            return (
              <div
                key={progress.disciplineId}
                className="flex flex-col gap-2 rounded-md border p-3 text-sm"
              >
                <span
                  className="text-muted-foreground tracking-label text-xs font-semibold uppercase"
                  dir="auto"
                >
                  {progress.disciplineName}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {progress.currentBeltColor ? (
                    <span
                      aria-hidden="true"
                      className="border-border h-3 w-6 shrink-0 rounded-full border"
                      style={{
                        backgroundColor: progress.currentBeltColor,
                      }}
                    />
                  ) : null}
                  <span className="font-medium" dir="auto">
                    {progress.nextBeltName
                      ? translate("progress.nextBelt", {
                          current:
                            progress.currentBeltName ??
                            translate("progress.unranked"),
                          next: progress.nextBeltName,
                        })
                      : (progress.currentBeltName ??
                        translate("progress.unranked"))}
                  </span>
                  {progress.nextBeltColor ? (
                    <span
                      aria-hidden="true"
                      className="border-border h-3 w-6 shrink-0 rounded-full border"
                      style={{ backgroundColor: progress.nextBeltColor }}
                    />
                  ) : null}
                </div>
                {atMaxRank ? (
                  <span className="text-muted-foreground text-xs">
                    {translate("progress.maxRank")}
                  </span>
                ) : null}
              </div>
            );
          })
        )}
        {nextGrading ? (
          <Badge
            variant="outline"
            className="w-fit gap-1.5 py-1 text-xs font-normal"
          >
            <CalendarDays className="size-3.5" aria-hidden="true" />
            {translate("progress.nextGrading", {
              name: nextGrading.name,
              date: formatDay(nextGrading.date),
            })}
          </Badge>
        ) : null}
      </div>
    </SectionCard>
  );
}
