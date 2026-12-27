import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Eye, RefreshCw } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { InfoCallout } from "@/components/info-callout";
import { LockedPage } from "@/components/learning/locked-page";
import { LearningScheduleView } from "@/components/learning/learning-schedule";
import { LearningVideo } from "@/components/learning/learning-video";
import { MarkdownContent } from "@/components/learning/markdown-content";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  getAdminLearningPage,
  getLearningPageAccess,
  listPreviewStudents,
} from "@/lib/db/learning";
import { getLearnerSchedule } from "@/lib/db/schedule";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ pageId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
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
    title: page
      ? translate("previewTitle", { title: page.title })
      : translate("preview"),
    robots: { index: false, follow: false },
  };
}

export default async function LearningPreviewPage({
  params,
  searchParams,
}: PageProps) {
  await requirePermission(PERMISSIONS.LEARNING_VIEW);
  const { pageId } = await params;
  const query = await searchParams;
  const translate = await getTranslations("AdminLearning");
  const page = await getAdminLearningPage(pageId);
  if (!page) notFound();

  const students = await listPreviewStudents();
  const selected =
    students.find((student) => student.id === query.studentId) ??
    students[0] ??
    null;
  const access = selected
    ? await getLearningPageAccess(selected.id, page.id)
    : null;
  const schedule =
    page.kind === "SCHEDULE" && selected
      ? await getLearnerSchedule(selected.id)
      : null;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          {
            label: translate("backToEditor"),
            href: `/admin/learning/${page.id}`,
          },
          { label: translate("preview") },
        ]}
      />
      <PageHeader
        icon={Eye}
        title={translate("previewTitle", { title: page.title })}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            {page.status === "DRAFT" ? (
              <Badge variant="outline">{translate("previewDraft")}</Badge>
            ) : null}
            {access ? (
              <Badge
                variant={access.state === "VISIBLE" ? "secondary" : "outline"}
              >
                {access.state === "VISIBLE"
                  ? translate("previewVisible")
                  : access.state === "LOCKED"
                    ? translate("previewLocked")
                    : translate("previewHidden")}
              </Badge>
            ) : (
              <Badge variant="outline">{translate("previewNoStudent")}</Badge>
            )}
          </div>
        }
        actions={
          <form method="get" className="flex items-end gap-2">
            <FormField
              label={translate("previewStudent")}
              htmlFor="preview-student"
            >
              {(controlProps) => (
                <select
                  {...controlProps}
                  name="studentId"
                  dir="auto"
                  defaultValue={selected?.id ?? ""}
                  className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 max-w-48 rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
                >
                  {students.map((student) => (
                    <option key={student.id} value={student.id} dir="auto">
                      {student.firstName} {student.lastName}
                    </option>
                  ))}
                </select>
              )}
            </FormField>
            <Button type="submit" size="sm" variant="outline">
              <RefreshCw className="size-4" aria-hidden="true" />
              {translate("previewUpdate")}
            </Button>
          </form>
        }
      />

      {page.status === "PUBLISHED" && access?.state === "LOCKED" ? (
        <LockedPage title={page.title} required={access.required} />
      ) : (
        <div className="flex flex-col gap-4">
          {page.status === "PUBLISHED" && access?.state === "HIDDEN" ? (
            <InfoCallout tone="warning">
              {translate("previewHiddenNote")}
            </InfoCallout>
          ) : null}
          {page.kind === "SCHEDULE" && schedule ? (
            <LearningScheduleView
              title={page.title}
              summary={page.summary}
              schedule={schedule}
              showDownload={false}
            />
          ) : (
            <>
              <div>
                <h2 className="text-xl font-semibold tracking-tight" dir="auto">
                  {page.title}
                </h2>
                {page.summary ? (
                  <p className="text-muted-foreground mt-1 text-sm" dir="auto">
                    {page.summary}
                  </p>
                ) : null}
              </div>
              {page.videoId ? (
                <LearningVideo videoId={page.videoId} title={page.title} />
              ) : null}
              <MarkdownContent markdown={page.bodyMarkdown} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
