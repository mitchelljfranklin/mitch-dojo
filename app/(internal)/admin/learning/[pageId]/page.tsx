import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CleanupLearningAssetsButton } from "@/components/learning/cleanup-learning-assets-button";
import { DeleteLearningPageButton } from "@/components/learning/delete-learning-page-button";
import { LearningPageEditor } from "@/components/learning/learning-page-editor";
import { LearningPageStatusButton } from "@/components/learning/learning-page-status-button";
import { setLearningHomePageAction } from "@/lib/actions/learning";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/lib/auth";
import {
  getAdminLearningPage,
  listDisciplinesWithBelts,
  listLearningGrantStudents,
  listLearningParentOptions,
  listUnusedLearningAssets,
} from "@/lib/db/learning";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ pageId: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { pageId } = await params;
  const page = await getAdminLearningPage(pageId);
  return {
    title: page?.title ?? "Learning page",
    robots: { index: false, follow: false },
  };
}

export default async function AdminLearningEditorPage({ params }: PageProps) {
  const user = await requirePermission(PERMISSIONS.LEARNING_VIEW);
  const { pageId } = await params;
  const translate = await getTranslations("AdminLearning");
  const page = await getAdminLearningPage(pageId);
  if (!page) notFound();

  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );
  const canAuthor =
    canManage || hasPermission(user.permissions, PERMISSIONS.LEARNING_AUTHOR);
  const canEdit = canManage || (canAuthor && page.status === "DRAFT");

  const [disciplines, parents, unusedAssets, students] = await Promise.all([
    listDisciplinesWithBelts(),
    listLearningParentOptions(),
    listUnusedLearningAssets(page.id),
    listLearningGrantStudents(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link
            href="/admin/learning"
            className="text-muted-foreground text-xs underline"
          >
            {translate("backToTree")}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">
            {page.title}
          </h1>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant={page.status === "PUBLISHED" ? "secondary" : "outline"}
            >
              {page.status === "PUBLISHED"
                ? translate("publishedBadge")
                : translate("draftBadge")}
            </Badge>
            <Badge variant="outline">
              {page.kind === "GROUP"
                ? translate("groupBadge")
                : page.kind === "SCHEDULE"
                  ? translate("scheduleBadge")
                  : translate("pageBadge")}
            </Badge>
            {page.isHome ? <Badge>{translate("homeBadge")}</Badge> : null}
            {page.updatedByName ? (
              <span className="text-muted-foreground text-xs">
                {translate("lastUpdatedBy", { name: page.updatedByName })}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href={`/admin/learning/preview/${page.id}`}>
              {translate("preview")}
            </Link>
          </Button>
          {canEdit && unusedAssets.length > 0 ? (
            <CleanupLearningAssetsButton
              pageId={page.id}
              count={unusedAssets.length}
              savedMarkdown={page.bodyMarkdown}
            />
          ) : null}
          {canManage ? (
            <>
              <LearningPageStatusButton
                pageId={page.id}
                published={page.status === "PUBLISHED"}
              />
              {page.kind === "CONTENT" && page.status === "PUBLISHED" ? (
                <form action={setLearningHomePageAction}>
                  <input type="hidden" name="pageId" value={page.id} />
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={page.isHome}
                  >
                    {translate("setHome")}
                  </Button>
                </form>
              ) : null}
              <DeleteLearningPageButton pageId={page.id} title={page.title} />
            </>
          ) : null}
        </div>
      </div>

      <LearningPageEditor
        key={page.updatedAt.toISOString()}
        page={page}
        disciplines={disciplines}
        parents={parents.filter(
          (parent) => parent.id !== page.id && parent.kind !== "SCHEDULE",
        )}
        students={students}
        canEdit={canEdit}
      />
    </div>
  );
}
