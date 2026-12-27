import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { GraduationCap } from "lucide-react";

import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/lib/auth";
import { parseIdParam } from "@/lib/query-params";
import {
  getLearningHealth,
  listAdminLearningPages,
  listLearningParentOptions,
} from "@/lib/db/learning";
import { LearningHealthPanel } from "@/components/learning/learning-health-panel";
import { LearningPageTree } from "@/components/learning/learning-page-tree";
import { NewLearningPageForm } from "@/components/learning/new-learning-page-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("AdminLearning");
  return { title: translate("metaTitle") };
}

export default async function AdminLearningPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requirePermission(PERMISSIONS.LEARNING_VIEW);
  const translate = await getTranslations("AdminLearning");
  const query = await searchParams;
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );
  const canAuthor =
    canManage || hasPermission(user.permissions, PERMISSIONS.LEARNING_AUTHOR);

  const [pages, parentOptions, healthIssues] = await Promise.all([
    listAdminLearningPages(),
    listLearningParentOptions(),
    getLearningHealth(),
  ]);
  const parentChoices = parentOptions.filter(
    (page) => page.kind === "GROUP" || page.kind === "CONTENT",
  );
  const requestedParentId = parseIdParam(query.parentId);
  const defaultParentId =
    requestedParentId &&
    parentChoices.some((page) => page.id === requestedParentId)
      ? requestedParentId
      : "";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={GraduationCap}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <LearningHealthPanel issues={healthIssues} canAuthor={canAuthor} />

      {canAuthor ? (
        <SectionCard
          id="new-page"
          className="scroll-mt-[calc(var(--app-header-height)+1rem)]"
          title={translate("newTitle")}
          description={translate("newDescription")}
        >
          <NewLearningPageForm
            key={defaultParentId || "root"}
            parents={parentChoices}
            defaultParentId={defaultParentId}
          />
        </SectionCard>
      ) : null}

      <SectionCard
        id="page-tree"
        className="scroll-mt-[calc(var(--app-header-height)+1rem)]"
        title={translate("treeTitle")}
        description={translate("treeDescription")}
      >
        <LearningPageTree pages={pages} canManage={canManage} />
      </SectionCard>
    </div>
  );
}
