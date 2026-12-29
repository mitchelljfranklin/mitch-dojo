import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Eye } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { InfoCallout } from "@/components/info-callout";
import { LockedPage } from "@/components/learning/locked-page";
import { LearningPreviewShell } from "@/components/learning/learning-preview-shell";
import { LearningScheduleView } from "@/components/learning/learning-schedule";
import { LearningVideo } from "@/components/learning/learning-video";
import { MarkdownContent } from "@/components/learning/markdown-content";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { isLearningEnabled } from "@/lib/settings";
import {
  getAdminLearningPage,
  getLearningAccessExplanation,
  getLearningMenu,
  getLearningPreviewRoster,
  type LearningAccessExplanation,
} from "@/lib/db/learning";
import {
  getLearnerSchedule,
  getLearnerScheduleContext,
} from "@/lib/db/schedule";

import { PreviewStudentForm } from "./preview-student-form";

import { normalizeSearchParams } from "@/lib/query-params";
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
  if (!(await isLearningEnabled())) notFound();
  const { pageId } = await params;
  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("AdminLearning");
  const page = await getAdminLearningPage(pageId);
  if (!page) notFound();

  const { students, accessByStudentId } = await getLearningPreviewRoster(
    page.id,
  );
  const selected =
    students.find((student) => student.id === query.studentId) ??
    students[0] ??
    null;
  const [explanation, menu, schedule, scheduleContext] = await Promise.all([
    selected
      ? getLearningAccessExplanation(selected.id, page.id)
      : Promise.resolve(null),
    selected ? getLearningMenu(selected.id) : Promise.resolve([]),
    page.kind === "SCHEDULE" && selected
      ? getLearnerSchedule(selected.id, { includeCancelled: true })
      : Promise.resolve(null),
    page.kind === "SCHEDULE" && selected
      ? getLearnerScheduleContext(selected.id)
      : Promise.resolve(null),
  ]);
  const access = selected ? (accessByStudentId.get(selected.id) ?? null) : null;
  const stateLabel = (state: "VISIBLE" | "LOCKED" | "HIDDEN") =>
    state === "VISIBLE"
      ? translate("previewVisible")
      : state === "LOCKED"
        ? translate("previewLocked")
        : translate("previewHidden");

  const representativeByState = new Map<
    "VISIBLE" | "LOCKED" | "HIDDEN",
    (typeof students)[number]
  >();
  for (const student of students) {
    if (student.id === selected?.id) continue;
    const state = accessByStudentId.get(student.id)?.state ?? "HIDDEN";
    if (!representativeByState.has(state)) {
      representativeByState.set(state, student);
    }
  }
  const otherStates = (["VISIBLE", "LOCKED", "HIDDEN"] as const).flatMap(
    (state) => {
      const student = representativeByState.get(state);
      return student ? [{ state, student }] : [];
    },
  );

  const studentName = selected
    ? `${selected.firstName} ${selected.lastName}`.trim()
    : "";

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
                {stateLabel(access.state)}
              </Badge>
            ) : (
              <Badge variant="outline">{translate("previewNoStudent")}</Badge>
            )}
          </div>
        }
        actions={
          <PreviewStudentForm
            students={students}
            selectedId={selected?.id ?? ""}
          />
        }
      />

      {selected && explanation ? (
        <WhyVisibleCard
          explanation={explanation}
          otherStates={otherStates}
          pageId={page.id}
        />
      ) : null}

      {selected ? (
        <div className="flex flex-col gap-3">
          <InfoCallout
            tone={page.status === "DRAFT" ? "warning" : "info"}
            title={translate("previewShellLabel")}
          >
            {page.status === "DRAFT"
              ? translate("previewBannerDraft")
              : translate("previewBanner", { name: studentName })}
          </InfoCallout>

          <LearningPreviewShell menu={menu} studentName={studentName}>
            {page.status === "PUBLISHED" && access?.state === "LOCKED" ? (
              <LockedPage
                title={page.title}
                required={access.required}
                preview
              />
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
                    context={scheduleContext}
                    showDownload={false}
                    embedded
                  />
                ) : (
                  <>
                    <div>
                      <h2
                        className="text-xl font-semibold tracking-tight"
                        dir="auto"
                      >
                        {page.title}
                      </h2>
                      {page.summary ? (
                        <p
                          className="text-muted-foreground mt-1 text-sm"
                          dir="auto"
                        >
                          {page.summary}
                        </p>
                      ) : null}
                    </div>
                    {page.videoId ? (
                      <LearningVideo
                        videoId={page.videoId}
                        title={page.title}
                      />
                    ) : null}
                    <MarkdownContent markdown={page.bodyMarkdown} />
                  </>
                )}
              </div>
            )}
          </LearningPreviewShell>
        </div>
      ) : null}
    </div>
  );
}

async function WhyVisibleCard({
  explanation,
  otherStates,
  pageId,
}: {
  explanation: LearningAccessExplanation;
  otherStates: {
    state: "VISIBLE" | "LOCKED" | "HIDDEN";
    student: {
      id: string;
      firstName: string;
      lastName: string;
    };
  }[];
  pageId: string;
}) {
  const translate = await getTranslations("AdminLearning");
  const stateLabel = (state: "VISIBLE" | "LOCKED" | "HIDDEN") =>
    state === "VISIBLE"
      ? translate("previewVisible")
      : state === "LOCKED"
        ? translate("previewLocked")
        : translate("previewHidden");

  return (
    <SectionCard
      title={translate("whyTitle")}
      actions={
        <Badge
          className={
            explanation.state === "VISIBLE"
              ? "bg-success/10 text-success-text"
              : explanation.state === "LOCKED"
                ? "bg-warning/10 text-warning-text"
                : "bg-muted text-muted-foreground"
          }
        >
          {explanation.state === "VISIBLE"
            ? translate("whyStateVisible")
            : explanation.state === "LOCKED"
              ? translate("whyStateLocked")
              : translate("whyStateHidden")}
        </Badge>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <ul className="flex list-disc flex-col gap-2 ps-4">
          {explanation.isDraft ? <li>{translate("whyDraft")}</li> : null}
          {explanation.granted ? <li>{translate("whyGranted")}</li> : null}
          {explanation.rules.length === 0 && !explanation.granted ? (
            <li>{translate("whyNoRules")}</li>
          ) : null}
          {explanation.rules.length > 0 ? (
            <li>
              <p className="font-medium">{translate("whyRulesHeading")}</p>
              <ul className="text-muted-foreground mt-1 flex list-disc flex-col gap-1 ps-4">
                {explanation.rules.map((rule, index) => {
                  const minimum =
                    rule.minimumBeltName ?? translate("whyRuleAnyRank");
                  const current = !rule.enrolled
                    ? translate("whyRuleNotEnrolled")
                    : (rule.currentBeltName ?? translate("whyRuleNoBelt"));
                  return (
                    <li key={`${rule.disciplineId}-${index}`}>
                      <span>
                        {translate("whyRuleLine", {
                          discipline: rule.disciplineName,
                          minimum,
                          current,
                        })}
                      </span>{" "}
                      <Badge
                        variant={rule.meets ? "secondary" : "outline"}
                        className={
                          rule.meets
                            ? "bg-success/10 text-success-text"
                            : undefined
                        }
                      >
                        {rule.meets
                          ? translate("whyRulePass")
                          : translate("whyRuleFail")}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            </li>
          ) : null}
          {explanation.required ? (
            <li>
              {translate("whyRequired", {
                belt: explanation.required.beltName,
                discipline: explanation.required.disciplineName,
              })}
            </li>
          ) : null}
          {explanation.blockingAncestor ? (
            <li>
              {translate("whyBlockedByParent", {
                title: explanation.blockingAncestor.title,
                state: stateLabel(explanation.blockingAncestor.state),
              })}
            </li>
          ) : null}
        </ul>

        <div className="border-border/60 border-t pt-4">
          <p className="font-medium">{translate("tryOtherStatesTitle")}</p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {translate("tryOtherStatesHint")}
          </p>
          {otherStates.length === 0 ? (
            <p className="text-muted-foreground mt-2 text-xs">
              {translate("tryOtherStatesEmpty")}
            </p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {otherStates.map(({ state, student }) => {
                const name = `${student.firstName} ${student.lastName}`.trim();
                return (
                  <li key={student.id}>
                    <Link
                      href={`/admin/learning/preview/${pageId}?studentId=${student.id}`}
                      className="hover:bg-accent focus-visible:ring-ring/50 inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium outline-none focus-visible:ring-2"
                    >
                      <Badge variant="outline">{stateLabel(state)}</Badge>
                      {translate("tryOtherStatesAs", { name })}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
