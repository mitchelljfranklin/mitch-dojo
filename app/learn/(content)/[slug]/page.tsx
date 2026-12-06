import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { LearningPageView } from "@/components/learning/learning-page-view";
import { LockedPage } from "@/components/learning/locked-page";
import {
  getLearningPageBySlug,
  getLearningPageSummaryBySlug,
} from "@/lib/db/learning";
import { getLearningContext } from "@/lib/learning/context";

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
  const context = await getLearningContext();
  if (!context) {
    return notFound();
  }
  if (!context.activeStudentId) {
    notFound();
  }

  const page = await getLearningPageBySlug(context.activeStudentId, slug);
  if (!page || page.access.state === "HIDDEN") {
    notFound();
  }
  if (page.access.state === "LOCKED") {
    return <LockedPage title={page.title} required={page.access.required} />;
  }

  return <LearningPageView page={page} />;
}
