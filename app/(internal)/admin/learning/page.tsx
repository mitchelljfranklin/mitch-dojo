import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { GraduationCap } from "lucide-react";

import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/lib/auth";
import { normalizeSearchParams, parseIdParam } from "@/lib/query-params";
import {
  getLearningHealth,
  getLearningSetupState,
  hasLearningSchedulePage,
  listAdminLearningPages,
  listLearningParentOptions,
} from "@/lib/db/learning";
import { LearningHealthPanel } from "@/components/learning/learning-health-panel";
import { LearningPageTree } from "@/components/learning/learning-page-tree";
import { LearningSetupChecklist } from "@/components/learning/learning-setup-checklist";
import { LearningTabs } from "@/components/learning/learning-tabs";
import { NewLearningPageForm } from "@/components/learning/new-learning-page-form";
import { buildLearningSetupChecklist } from "@/lib/learning/setup";
import { getEmailSettings, isLearningEnabled } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("AdminLearning");
  return { title: translate("metaTitle") };
}

export default async function AdminLearningPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission(PERMISSIONS.LEARNING_VIEW);
  if (!(await isLearningEnabled())) notFound();
  const translate = await getTranslations("AdminLearning");
  const query = normalizeSearchParams(await searchParams);
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );
  const canAuthor =
    canManage || hasPermission(user.permissions, PERMISSIONS.LEARNING_AUTHOR);
  const canViewLearners = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const canEditStudents =
    canViewLearners &&
    hasPermission(user.permissions, PERMISSIONS.STUDENTS_EDIT);

  const [
    pages,
    parentOptions,
    healthIssues,
    setupState,
    emailSettings,
    hasSchedulePage,
  ] = await Promise.all([
    listAdminLearningPages(),
    listLearningParentOptions(),
    getLearningHealth(),
    getLearningSetupState(),
    getEmailSettings(),
    hasLearningSchedulePage(),
  ]);
  const setupItems = buildLearningSetupChecklist({
    ...setupState,
    smtpConfigured: emailSettings.smtpHost.trim().length > 0,
  }).filter((item) =>
    item.permissions.every((permission) =>
      hasPermission(user.permissions, permission),
    ),
  );
  const parentChoices = parentOptions.filter(
    (page) => page.kind === "GROUP" || page.kind === "CONTENT",
  );
  const treePages = pages.map((page) => ({
    id: page.id,
    kind: page.kind,
    title: page.title,
    parentId: page.parentId,
    sortOrder: page.sortOrder,
    status: page.status,
    isHome: page.isHome,
    showInMenu: page.showInMenu,
    ruleCount: page.rules.length,
    grantCount: page.grantedStudentIds.length,
  }));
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

      <LearningTabs active="pages" showLearners={canViewLearners} />

      <LearningSetupChecklist items={setupItems} />

      <LearningHealthPanel
        issues={healthIssues}
        canAuthor={canAuthor}
        canEditStudents={canEditStudents}
      />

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
            hasSchedulePage={hasSchedulePage}
          />
        </SectionCard>
      ) : null}

      <SectionCard
        id="page-tree"
        className="scroll-mt-[calc(var(--app-header-height)+1rem)]"
        title={translate("treeTitle")}
        description={translate("treeDescription")}
      >
        <LearningPageTree
          pages={treePages}
          canManage={canManage}
          canAuthor={canAuthor}
          persistenceKey={`learning-tree-expanded:${user.id}`}
        />
      </SectionCard>
    </div>
  );
}
