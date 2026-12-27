import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BookOpen } from "lucide-react";

import { LearnerHomeDashboard } from "@/components/learning/learner-home-dashboard";
import { LearningPageView } from "@/components/learning/learning-page-view";
import { LockedPage } from "@/components/learning/locked-page";
import { PageHeader } from "@/components/page-header";
import {
  getHomeLearningPage,
  getLearnerRankSummaries,
  getLearningMenu,
  getPublishedLearningPageByKind,
} from "@/lib/db/learning";
import { getLearnerUpcomingSessions } from "@/lib/db/schedule";
import { getLearningContext } from "@/lib/learning/context";
import { formatLearnerRanks } from "@/lib/learning/ranks";
import {
  findFirstVisibleContent,
  flattenVisibleContent,
} from "@/lib/learning/tree";

export const dynamic = "force-dynamic";

export default async function LearningHomePage() {
  const context = await getLearningContext();
  if (!context) redirect("/learn/login");
  if (!context.activeStudentId) redirect("/learn/account");
  const studentId = context.activeStudentId;

  const [page, menu, ranks, schedulePage] = await Promise.all([
    getHomeLearningPage(studentId),
    getLearningMenu(studentId),
    getLearnerRankSummaries(studentId),
    getPublishedLearningPageByKind(studentId, "SCHEDULE"),
  ]);

  const translate = await getTranslations("LearningUI.page");

  if (!page) {
    return (
      <PageHeader
        icon={BookOpen}
        title={translate("emptyTitle")}
        description={translate("emptyBody")}
      />
    );
  }

  if (page.access.state === "LOCKED") {
    const unlockedPages = flattenVisibleContent(menu)
      .filter((node) => node.slug !== null)
      .slice(0, 4)
      .map((node) => ({
        id: node.id,
        title: node.title,
        slug: node.slug as string,
        isHome: false,
      }));
    return (
      <LockedPage
        title={page.title}
        required={page.access.required}
        currentRankLabel={formatLearnerRanks(ranks, {
          entry: (discipline, belt) =>
            translate("rankEntry", { discipline, belt }),
          entryNoBelt: (discipline) =>
            translate("rankEntryNoBelt", { discipline }),
        })}
        unlockedPages={unlockedPages}
      />
    );
  }

  const scheduleVisible = schedulePage?.access.state === "VISIBLE";
  const nextSessions = scheduleVisible
    ? await getLearnerUpcomingSessions(studentId, { limit: 1 })
    : [];
  const nextContent = findFirstVisibleContent(menu);

  return (
    <LearningPageView
      page={page}
      currentRanks={ranks}
      beforeContent={
        <LearnerHomeDashboard
          studentName={context.activeStudentName ?? context.email}
          ranks={ranks}
          nextSession={nextSessions[0] ?? null}
          scheduleVisible={scheduleVisible}
          continuePage={
            nextContent?.slug
              ? {
                  title: nextContent.title,
                  slug: nextContent.slug,
                  summary: nextContent.summary,
                }
              : null
          }
        />
      }
    />
  );
}
