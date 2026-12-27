import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { GraduationCap } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/lib/auth";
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={GraduationCap}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <LearningHealthPanel issues={healthIssues} />

      {canAuthor ? (
        <Card id="new-page" className="scroll-mt-4">
          <CardHeader>
            <CardTitle>{translate("newTitle")}</CardTitle>
            <CardDescription>{translate("newDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <NewLearningPageForm
              key={query.parentId ?? "root"}
              parents={parentOptions.filter(
                (page) => page.kind === "GROUP" || page.kind === "CONTENT",
              )}
              defaultParentId={query.parentId ?? ""}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{translate("treeTitle")}</CardTitle>
          <CardDescription>{translate("treeDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <LearningPageTree pages={pages} canManage={canManage} />
        </CardContent>
      </Card>
    </div>
  );
}
