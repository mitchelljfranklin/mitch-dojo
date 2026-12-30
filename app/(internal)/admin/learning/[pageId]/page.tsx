import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Eye, House } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { CleanupLearningAssetsButton } from "@/components/learning/cleanup-learning-assets-button";
import { DeleteLearningPageButton } from "@/components/learning/delete-learning-page-button";
import { LearningEditorSaveProvider } from "@/components/learning/learning-editor-save-state";
import { LearningPageEditor } from "@/components/learning/learning-page-editor";
import { LearningPageHistory } from "@/components/learning/learning-page-history";
import { LearningPageStatusButton } from "@/components/learning/learning-page-status-button";
import { LearningHeaderSaveButton } from "@/components/learning/learning-header-save-button";
import { setLearningHomePageAction } from "@/lib/actions/learning";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/lib/auth";
import { isLearningEnabled } from "@/lib/settings";
import {
  getAdminLearningPage,
  hasLearningSchedulePage,
  listDisciplinesWithBelts,
  listLearningGrantStudents,
  listLearningPageRevisions,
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
  const [page, translate] = await Promise.all([
    getAdminLearningPage(pageId),
    getTranslations("AdminLearning"),
  ]);
  return {
    title: page?.title ?? translate("title"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminLearningEditorPage({ params }: PageProps) {
  const user = await requirePermission(PERMISSIONS.LEARNING_VIEW);
  if (!(await isLearningEnabled())) notFound();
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
  const canViewStudentEmails = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );

  const [
    disciplines,
    parents,
    unusedAssets,
    students,
    revisions,
    otherSchedule,
  ] = await Promise.all([
    listDisciplinesWithBelts(),
    listLearningParentOptions(),
    listUnusedLearningAssets(page.id),
    listLearningGrantStudents({
      includeEmail: canViewStudentEmails,
      includeStudentIds: page.grantedStudentIds,
    }),
    listLearningPageRevisions(page.id),
    hasLearningSchedulePage(page.id),
  ]);

  return (
    <LearningEditorSaveProvider>
      <div className="flex flex-col gap-6">
        <Breadcrumbs
          segments={[
            { label: translate("backToTree"), href: "/admin/learning" },
            { label: page.title },
          ]}
        />
        <PageHeader
          icon={Eye}
          title={page.title}
          meta={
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
          }
          actions={
            <>
              {canEdit ? (
                <LearningHeaderSaveButton formId="learning-page-form" />
              ) : null}
              <Button asChild size="sm" variant="outline">
                <Link href={`/admin/learning/preview/${page.id}`}>
                  <Eye className="size-4" aria-hidden="true" />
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
                  {page.kind === "CONTENT" &&
                  page.status === "PUBLISHED" &&
                  !page.isHome ? (
                    <form action={setLearningHomePageAction}>
                      <input type="hidden" name="pageId" value={page.id} />
                      <SubmitButton
                        type="submit"
                        size="sm"
                        variant="outline"
                        icon={<House className="size-4" aria-hidden="true" />}
                      >
                        {translate("setHome")}
                      </SubmitButton>
                    </form>
                  ) : null}
                  <DeleteLearningPageButton
                    pageId={page.id}
                    title={page.title}
                  />
                </>
              ) : null}
            </>
          }
        />

        <LearningPageEditor
          key={page.id}
          page={page}
          disciplines={disciplines}
          parents={parents.filter(
            (parent) => parent.id !== page.id && parent.kind !== "SCHEDULE",
          )}
          students={students}
          canEdit={canEdit}
          hasOtherSchedulePage={otherSchedule}
        />
        <LearningPageHistory
          pageId={page.id}
          revisions={revisions}
          canEdit={canEdit}
        />
      </div>
    </LearningEditorSaveProvider>
  );
}
