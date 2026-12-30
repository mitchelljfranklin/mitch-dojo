import { cookies } from "next/headers";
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
  listUnlockedLearningPages,
} from "@/lib/db/learning";
import { getLearnerUpcomingSessions } from "@/lib/db/schedule";
import { getLearningContext } from "@/lib/learning/context";
import { requireLearningContentEnabled } from "@/lib/learning/enabled";
import { formatLearnerRanks } from "@/lib/learning/ranks";
import {
  getLearningLastPage,
  LEARNING_LAST_PAGE_COOKIE,
} from "@/lib/learning/resume";
import {
  findFirstVisibleContent,
  findVisibleContentById,
} from "@/lib/learning/tree";

export const dynamic = "force-dynamic";

export default async function LearningHomePage() {
  await requireLearningContentEnabled();
  const context = await getLearningContext();
  if (!context) redirect("/learn/login");
  if (!context.activeStudentId) redirect("/learn/account");
  const studentId = context.activeStudentId;

  const [page, ranks, schedulePage] = await Promise.all([
    getHomeLearningPage(studentId),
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
    const unlockedPages = await listUnlockedLearningPages(studentId);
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
  const [menu, nextSessions, cookieStore] = await Promise.all([
    getLearningMenu(studentId),
    scheduleVisible
      ? getLearnerUpcomingSessions(studentId, { limit: 1 })
      : Promise.resolve([]),
    cookies(),
  ]);
  const lastViewedPageId = getLearningLastPage(
    cookieStore.get(LEARNING_LAST_PAGE_COOKIE)?.value,
    studentId,
  );
  const nextContent =
    findVisibleContentById(menu, lastViewedPageId) ??
    findFirstVisibleContent(menu);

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
