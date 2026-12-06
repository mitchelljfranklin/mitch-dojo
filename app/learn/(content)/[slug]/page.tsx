import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LearningPageView } from "@/components/learning/learning-page-view";
import { LockedPage } from "@/components/learning/locked-page";
import { prisma } from "@/lib/prisma";
import { getLearningPageBySlug } from "@/lib/db/learning";
import { getLearningContext } from "@/lib/learning/context";

export const dynamic = "force-dynamic";

type LearningPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: LearningPageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await prisma.learningPage.findUnique({
    where: { slug },
    select: { title: true, status: true },
  });
  return {
    title: page?.status === "PUBLISHED" ? page.title : "Learning",
    robots: { index: false, follow: false },
  };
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
