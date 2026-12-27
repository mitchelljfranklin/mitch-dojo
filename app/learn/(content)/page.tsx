import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BookOpen } from "lucide-react";

import { LearningPageView } from "@/components/learning/learning-page-view";
import { LockedPage } from "@/components/learning/locked-page";
import { PageHeader } from "@/components/page-header";
import { getHomeLearningPage } from "@/lib/db/learning";
import { getLearningContext } from "@/lib/learning/context";

export const dynamic = "force-dynamic";

export default async function LearningHomePage() {
  const context = await getLearningContext();
  if (!context) redirect("/learn/login");
  if (!context.activeStudentId) redirect("/learn/account");

  const page = await getHomeLearningPage(context.activeStudentId);
  if (!page) {
    const translate = await getTranslations("LearningUI.page");
    return (
      <PageHeader
        icon={BookOpen}
        title={translate("emptyTitle")}
        description={translate("emptyBody")}
      />
    );
  }

  if (page.access.state === "LOCKED") {
    return <LockedPage title={page.title} required={page.access.required} />;
  }

  return <LearningPageView page={page} />;
}
