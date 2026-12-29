import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowRight, CalendarDays, PlayCircle } from "lucide-react";

import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { LearnerRankSummary } from "@/lib/db/learning";
import type { LearnerUpcomingSession } from "@/lib/db/schedule";

type LearnerHomeDashboardProps = {
  studentName: string;
  ranks: LearnerRankSummary[];
  nextSession: LearnerUpcomingSession | null;
  scheduleVisible: boolean;
  continuePage: {
    title: string;
    slug: string;
    summary: string | null;
  } | null;
};

// Learner dashboard strip shown above the editable home page content. It reads
// only real learner data: current ranks, the next class (only when the
// SCHEDULE page is visible/unlocked), and Continue (the last viewed lesson,
// falling back to the first unlocked content page).
export async function LearnerHomeDashboard({
  studentName,
  ranks,
  nextSession,
  scheduleVisible,
  continuePage,
}: LearnerHomeDashboardProps) {
  const translate = await getTranslations("LearningUI.home");
  const formatter = await getFormatter();

  return (
    <section className="flex flex-col gap-4">
      <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-lg font-semibold" dir="auto">
            {translate("greeting", { name: studentName })}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {ranks.length === 0 ? (
              <span className="text-muted-foreground text-sm">
                {translate("noRanks")}
              </span>
            ) : (
              ranks.map((rank) => (
                <Badge
                  key={rank.disciplineId}
                  variant="outline"
                  className="bg-card"
                  dir="auto"
                >
                  {rank.disciplineName} · {rank.beltName ?? translate("noRank")}
                </Badge>
              ))
            )}
          </div>
        </div>
      </div>

      {continuePage || scheduleVisible ? (
        <div className="grid gap-4 md:grid-cols-2">
          {continuePage ? (
            <SectionCard
              title={translate("continueTitle")}
              description={translate("continueDescription")}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <PlayCircle
                    className="text-muted-foreground mt-0.5 size-5 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h3 className="font-medium" dir="auto">
                      {continuePage.title}
                    </h3>
                    {continuePage.summary ? (
                      <p className="text-muted-foreground text-sm" dir="auto">
                        {continuePage.summary}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/learn/${continuePage.slug}`}>
                      {translate("openPage")}
                      <ArrowRight
                        className="size-4 rtl:rotate-180"
                        aria-hidden="true"
                      />
                    </Link>
                  </Button>
                </div>
              </div>
            </SectionCard>
          ) : null}

          {scheduleVisible ? (
            <SectionCard
              title={translate("scheduleTitle")}
              description={translate("scheduleDescription")}
            >
              <div className="flex flex-col gap-3">
                {nextSession ? (
                  <div className="flex items-start gap-3">
                    <CalendarDays
                      className="text-muted-foreground mt-0.5 size-5 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <h3 className="font-medium" dir="auto">
                        {translate("nextClass", {
                          course: nextSession.courseName,
                        })}
                      </h3>
                      <p className="text-muted-foreground text-sm tabular-nums">
                        {formatter.dateTime(nextSession.date, {
                          weekday: "short",
                          day: "2-digit",
                          month: "short",
                          timeZone: "UTC",
                        })}{" "}
                        · {nextSession.startTime}–{nextSession.endTime}
                      </p>
                      <p className="text-muted-foreground text-xs" dir="auto">
                        {nextSession.locationName}
                        {nextSession.trainerName
                          ? ` · ${nextSession.trainerName}`
                          : ""}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    {translate("noUpcoming")}
                  </p>
                )}
                <div>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/learn/schedule">
                      <CalendarDays className="size-4" aria-hidden="true" />
                      {translate("viewTimetable")}
                    </Link>
                  </Button>
                </div>
              </div>
            </SectionCard>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
