import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  const page = await getAdminLearningPage(pageId);
  return {
    title: page ? `Preview - ${page.title}` : "Preview",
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/admin/learning/${page.id}`}
            className="text-muted-foreground text-xs underline"
          >
            {translate("backToEditor")}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">
            {translate("previewTitle", { title: page.title })}
          </h1>
        </div>
        <form method="get" className="flex items-end gap-2">
          <label className="grid gap-1 text-xs">
            {translate("previewStudent")}
            <select
              name="studentId"
              defaultValue={selected?.id ?? ""}
              className="border-input bg-background h-8 rounded-md border px-2 text-sm"
            >
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.firstName} {student.lastName}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" size="sm" variant="outline">
            {translate("previewUpdate")}
          </Button>
        </form>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {page.status === "DRAFT" ? (
          <Badge variant="outline">{translate("previewDraft")}</Badge>
        ) : null}
        {access ? (
          <Badge variant={access.state === "VISIBLE" ? "secondary" : "outline"}>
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

      {page.status === "PUBLISHED" && access?.state === "LOCKED" ? (
        <LockedPage title={page.title} required={access.required} />
      ) : (
        <div className="flex flex-col gap-4">
          {page.status === "PUBLISHED" && access?.state === "HIDDEN" ? (
            <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              {translate("previewHiddenNote")}
            </p>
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
                <h2 className="text-xl font-semibold tracking-tight">
                  {page.title}
                </h2>
                {page.summary ? (
                  <p className="text-muted-foreground mt-1 text-sm">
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
