import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Users } from "lucide-react";

import { LearningLearnersOverview } from "@/components/learning/learning-learners-overview";
import { LearningTabs } from "@/components/learning/learning-tabs";
import { PageHeader } from "@/components/page-header";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/lib/auth";
import { listLearnerAccessOverview } from "@/lib/db/learners";
import { isLearningEnabled } from "@/lib/settings";
import {
  matchesLearningAccessFilter,
  matchesLearningAccessSearch,
  parseLearningAccessFilter,
} from "@/lib/learning/access-filter";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("AdminLearning.learners");
  return { title: translate("metaTitle") };
}

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstQueryValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminLearningLearnersPage({
  searchParams,
}: PageProps) {
  const user = await requirePermission(PERMISSIONS.STUDENTS_VIEW);
  if (!hasPermission(user.permissions, PERMISSIONS.LEARNING_VIEW)) {
    redirect("/dashboard");
  }
  if (!(await isLearningEnabled())) notFound();
  const translate = await getTranslations("AdminLearning.learners");
  const query = await searchParams;
  const search = firstQueryValue(query.q).trim().slice(0, 100);
  const accessFilter = parseLearningAccessFilter(query.access);
  const allRows = await listLearnerAccessOverview();
  const rows = allRows.filter(
    (row) =>
      matchesLearningAccessFilter(row, accessFilter) &&
      matchesLearningAccessSearch(row, search),
  );
  const canInvite = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_INVITE,
  );
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Users}
        title={translate("title")}
        description={translate("description")}
      />
      <LearningTabs active="learners" />
      <LearningLearnersOverview
        rows={rows}
        totalCount={allRows.length}
        search={search}
        accessFilter={accessFilter}
        canInvite={canInvite}
        canManage={canManage}
      />
    </div>
  );
}
