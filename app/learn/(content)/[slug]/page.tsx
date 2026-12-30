import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { LearningPageView } from "@/components/learning/learning-page-view";
import { LearningVisitRecorder } from "@/components/learning/learning-visit-recorder";
import { LockedPage } from "@/components/learning/locked-page";
import {
  getLearningPageBySlug,
  getLearningPageNeighbors,
  getLearningPageSummaryBySlug,
  getLearnerRankSummaries,
  listUnlockedLearningPages,
} from "@/lib/db/learning";
import { getLearningContext } from "@/lib/learning/context";
import { requireLearningContentEnabled } from "@/lib/learning/enabled";
import { formatLearnerRanks } from "@/lib/learning/ranks";
import { isLearningEnabled } from "@/lib/settings";

export const dynamic = "force-dynamic";

type LearningPageProps = {
  params: Promise<{ slug: string }>;
};

// Only expose a title the learner is allowed to know about: a hidden page
// (wrong discipline, draft, or hidden ancestor) must 404 with a generic title.
export async function generateMetadata({
  params,
}: LearningPageProps): Promise<Metadata> {
  const { slug } = await params;
  const translate = await getTranslations("LearningUI.page");
  const robots = { index: false, follow: false };
  if (!(await isLearningEnabled())) {
    return { title: translate("metaTitle"), robots };
  }
  const context = await getLearningContext();
  if (!context?.activeStudentId) {
    return { title: translate("metaTitle"), robots };
  }

  const page = await getLearningPageSummaryBySlug(
    context.activeStudentId,
    slug,
  );
  if (!page || page.access.state === "HIDDEN") {
    return { title: translate("metaTitle"), robots };
  }
  return { title: page.title, robots };
}

export default async function LearningContentPage({
  params,
}: LearningPageProps) {
  const { slug } = await params;
  await requireLearningContentEnabled();
  const context = await getLearningContext();
  if (!context) {
    return notFound();
  }
  if (!context.activeStudentId) {
    notFound();
  }
  const studentId = context.activeStudentId;

  const page = await getLearningPageBySlug(studentId, slug);
  if (!page || page.access.state === "HIDDEN") {
    notFound();
  }
  if (page.access.state === "LOCKED") {
    const translate = await getTranslations("LearningUI.page");
    const [ranks, unlockedPages] = await Promise.all([
      getLearnerRankSummaries(studentId),
      listUnlockedLearningPages(studentId),
    ]);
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

  const [neighbors, ranks] = await Promise.all([
    getLearningPageNeighbors(studentId, page.id),
    getLearnerRankSummaries(studentId),
  ]);
  return (
    <>
      <LearningVisitRecorder pageId={page.id} />
      <LearningPageView
        page={page}
        neighbors={neighbors}
        currentRanks={ranks}
      />
    </>
  );
}
