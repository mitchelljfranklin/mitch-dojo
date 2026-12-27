import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { LearningScheduleView } from "@/components/learning/learning-schedule";
import { LockedPage } from "@/components/learning/locked-page";
import { getPublishedLearningPageByKind } from "@/lib/db/learning";
import {
  getLearnerSchedule,
  getLearnerScheduleContext,
} from "@/lib/db/schedule";
import { getLearningContext } from "@/lib/learning/context";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("LearningUI.page");
  const robots = { index: false, follow: false };
  const context = await getLearningContext();
  if (!context?.activeStudentId) {
    return { title: translate("metaTitle"), robots };
  }

  const page = await getPublishedLearningPageByKind(
    context.activeStudentId,
    "SCHEDULE",
  );
  if (!page || page.access.state === "HIDDEN") {
    return { title: translate("metaTitle"), robots };
  }
  return { title: page.title, robots };
}

// System route for the single SCHEDULE page in the tree. Rules on that page
// decide whether the learner sees the timetable, a gate, or a 404.
export default async function LearningSchedulePage() {
  const context = await getLearningContext();
  if (!context) redirect("/learn/login");
  if (!context.activeStudentId) redirect("/learn/account");

  const page = await getPublishedLearningPageByKind(
    context.activeStudentId,
    "SCHEDULE",
  );
  if (!page || page.access.state === "HIDDEN") notFound();

  if (page.access.state === "LOCKED") {
    return <LockedPage title={page.title} required={page.access.required} />;
  }

  const [schedule, scheduleContext] = await Promise.all([
    getLearnerSchedule(context.activeStudentId, { includeCancelled: true }),
    getLearnerScheduleContext(context.activeStudentId),
  ]);
  return (
    <LearningScheduleView
      title={page.title}
      summary={page.summary}
      schedule={schedule}
      context={scheduleContext}
      calendarHref={`/api/learn/calendar?child=${encodeURIComponent(
        context.activeStudentId,
      )}`}
    />
  );
}
