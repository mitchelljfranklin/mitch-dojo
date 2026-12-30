"use client";

import { ActionForm } from "@/components/action-form";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock, Save } from "lucide-react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { InfoCallout } from "@/components/info-callout";
import { useLearningEditorSaveState } from "@/components/learning/learning-editor-save-state";
import { MarkdownContent } from "@/components/learning/markdown-content";
import { MarkdownEditor } from "@/components/learning/markdown-editor";
import { LearningRulesEditor } from "@/components/learning/learning-rules-editor";
import { LearningStudentGrantsEditor } from "@/components/learning/learning-student-grants-editor";
import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  updateLearningPageAction,
  type LearningActionState,
} from "@/lib/actions/learning";
import type { AdminLearningPage } from "@/lib/db/learning";

type DisciplineOption = {
  id: string;
  name: string;
  beltRangeEntries: { id: string; name: string; order: number }[];
};

type ParentOption = {
  id: string;
  title: string;
  parentId: string | null;
  depth: number;
};

type StudentOption = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  status: string;
  disciplines: string[];
};

export function LearningPageEditor({
  page,
  disciplines,
  parents,
  students,
  canEdit,
  hasOtherSchedulePage,
}: {
  page: AdminLearningPage;
  disciplines: DisciplineOption[];
  parents: ParentOption[];
  students: StudentOption[];
  canEdit: boolean;
  hasOtherSchedulePage: boolean;
}) {
  const translate = useTranslations("AdminLearning");
  const router = useRouter();
  const [pendingLeaveHref, setPendingLeaveHref] = useState<string | null>(null);
  const [state, formAction, isPending] = useActionState<
    LearningActionState,
    FormData
  >(updateLearningPageAction, undefined);
  useActionFeedback(state);
  const { setPending } = useLearningEditorSaveState();
  useEffect(() => {
    setPending(isPending);
  }, [isPending, setPending]);
  useEffect(() => {
    return () => setPending(false);
  }, [setPending]);
  // React resets an uncontrolled form after a server-action submission, even
  // when the action returns a validation error. Controlled fields keep the
  // author's input on failure instead of reverting to the last saved values.
  const [kind, setKind] = useState(page.kind);
  const [title, setTitle] = useState(page.title);
  const [menuLabel, setMenuLabel] = useState(page.menuLabel ?? "");
  const [parentId, setParentId] = useState(page.parentId ?? "");
  const [slug, setSlug] = useState(page.slug ?? "");
  const [sortOrder, setSortOrder] = useState(String(page.sortOrder));
  const [summary, setSummary] = useState(page.summary ?? "");
  const [showInMenu, setShowInMenu] = useState(page.showInMenu);
  const [bodyMarkdown, setBodyMarkdown] = useState(page.bodyMarkdown);
  const [videoUrl, setVideoUrl] = useState(page.videoId ?? "");
  const [dirty, setDirty] = useState(false);
  const [syncKey, setSyncKey] = useState(page.updatedAt.toISOString());
  const editVersionRef = useRef(0);
  const submittedVersionRef = useRef(0);
  const lastServerUpdatedAtRef = useRef(page.updatedAt.toISOString());
  const saveBarRef = useRef<HTMLDivElement>(null);
  const [saveBarHeight, setSaveBarHeight] = useState(0);
  const adoptServerChangeRef = useRef(false);
  const kindHint = translate(
    kind === "GROUP"
      ? "form.kindHints.group"
      : kind === "SCHEDULE"
        ? "form.kindHints.schedule"
        : "form.kindHints.content",
  );
  const scheduleTaken =
    hasOtherSchedulePage ||
    (state !== undefined &&
      "error" in state &&
      state.error === translate("errors.scheduleExists"));

  function markDirty() {
    editVersionRef.current += 1;
    setDirty(true);
  }

  useEffect(() => {
    if (
      state &&
      "ok" in state &&
      editVersionRef.current === submittedVersionRef.current
    ) {
      setDirty(false);
    }
  }, [state]);

  useEffect(() => {
    const handleRestored = () => {
      adoptServerChangeRef.current = true;
    };
    window.addEventListener("learning-page-restored", handleRestored);
    return () => {
      window.removeEventListener("learning-page-restored", handleRestored);
    };
  }, []);

  // Adopt fresh server values after a save/restore only when no newer local
  // edits were made while the save was in flight (restoring explicitly
  // discards unsaved edits after its confirmation).
  useEffect(() => {
    const nextUpdatedAt = page.updatedAt.toISOString();
    if (nextUpdatedAt === lastServerUpdatedAtRef.current) return;
    lastServerUpdatedAtRef.current = nextUpdatedAt;
    const adopt =
      editVersionRef.current === submittedVersionRef.current ||
      adoptServerChangeRef.current;
    adoptServerChangeRef.current = false;
    if (!adopt) return;
    editVersionRef.current = 0;
    submittedVersionRef.current = 0;
    setKind(page.kind);
    setTitle(page.title);
    setMenuLabel(page.menuLabel ?? "");
    setParentId(page.parentId ?? "");
    setSlug(page.slug ?? "");
    setSortOrder(String(page.sortOrder));
    setSummary(page.summary ?? "");
    setShowInMenu(page.showInMenu);
    setBodyMarkdown(page.bodyMarkdown);
    setVideoUrl(page.videoId ?? "");
    setSyncKey(nextUpdatedAt);
    setDirty(false);
  }, [page]);

  useEffect(() => {
    const element = saveBarRef.current;
    if (!element) return;
    const measure = () =>
      setSaveBarHeight(element.getBoundingClientRect().height);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    const frameId = window.requestAnimationFrame(measure);
    return () => {
      window.cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const handleDocumentClick = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      if (anchor.getAttribute("target") === "_blank") return;
      event.preventDefault();
      event.stopPropagation();
      setPendingLeaveHref(href);
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [dirty]);

  if (!canEdit) {
    return (
      <div className="flex flex-col gap-4">
        <InfoCallout
          tone="neutral"
          title={translate("readOnlyTitle")}
          icon={<Lock className="size-4" />}
        >
          {translate("readOnlyPublished")}
        </InfoCallout>
        {page.summary ? (
          <p className="text-muted-foreground text-sm" dir="auto">
            {page.summary}
          </p>
        ) : null}
        {page.kind === "SCHEDULE" ? (
          <p className="text-muted-foreground rounded-md border p-3 text-sm">
            {translate("form.scheduleNote")}
          </p>
        ) : (
          <MarkdownContent markdown={page.bodyMarkdown} />
        )}
      </div>
    );
  }
  return (
    <ActionForm
      id="learning-page-form"
      action={formAction}
      onSubmit={() => {
        submittedVersionRef.current = editVersionRef.current;
      }}
      style={
        (saveBarHeight > 0
          ? { "--learning-savebar-height": `${saveBarHeight}px` }
          : {}) as CSSProperties
      }
      className="flex flex-col gap-6"
    >
      <input type="hidden" name="pageId" value={page.id} />

      <div
        ref={saveBarRef}
        className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-[var(--app-header-height)] z-[5] flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 backdrop-blur"
      >
        <div
          className="flex items-center gap-2"
          role="status"
          aria-live="polite"
        >
          {dirty ? (
            <>
              <Badge className="bg-warning/10 text-warning-text">
                {translate("unsavedChanges")}
              </Badge>
              <span className="text-muted-foreground text-xs">
                {translate("previewSavedOnlyHint")}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground text-xs">
              {translate("savedChangesNote")}
            </span>
          )}
        </div>
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          icon={<Save className="size-4" aria-hidden="true" />}
        >
          {isPending ? translate("form.saving") : translate("form.save")}
        </SubmitButton>
      </div>

      <SectionCard
        title={translate("sectionDetailsTitle")}
        description={translate("sectionDetailsDescription")}
      >
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 md:grid-cols-2">
            <FormField label={translate("form.title")} htmlFor="page-title">
              <Input
                id="page-title"
                name="title"
                dir="auto"
                value={title}
                onChange={(event) => {
                  markDirty();
                  setTitle(event.target.value);
                }}
                required
                maxLength={160}
              />
            </FormField>
            <FormField
              label={translate("form.menuLabel")}
              htmlFor="page-menu-label"
              helpText={translate("form.menuLabelHint")}
            >
              <Input
                id="page-menu-label"
                name="menuLabel"
                dir="auto"
                value={menuLabel}
                onChange={(event) => {
                  markDirty();
                  setMenuLabel(event.target.value);
                }}
                maxLength={80}
              />
            </FormField>
            <FormField
              label={translate("form.kind")}
              htmlFor="page-kind"
              helpText={
                <span className="flex flex-col gap-0.5">
                  <span>{kindHint}</span>
                  {scheduleTaken ? (
                    <span>{translate("form.scheduleDisabledHint")}</span>
                  ) : null}
                </span>
              }
            >
              <select
                id="page-kind"
                name="kind"
                className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
                value={kind}
                onChange={(event) => {
                  markDirty();
                  setKind(
                    event.target.value as "CONTENT" | "GROUP" | "SCHEDULE",
                  );
                }}
              >
                <option value="CONTENT">{translate("form.kindContent")}</option>
                <option value="GROUP">{translate("form.kindGroup")}</option>
                <option value="SCHEDULE" disabled={scheduleTaken}>
                  {translate(
                    scheduleTaken
                      ? "form.kindScheduleTaken"
                      : "form.kindSchedule",
                  )}
                </option>
              </select>
            </FormField>
            <FormField label={translate("form.parent")} htmlFor="page-parent">
              <select
                id="page-parent"
                name="parentId"
                className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
                value={parentId}
                onChange={(event) => {
                  markDirty();
                  setParentId(event.target.value);
                }}
              >
                <option value="">{translate("form.parentNone")}</option>
                {parents.map((parent) => (
                  <option key={parent.id} value={parent.id} dir="auto">
                    {"— ".repeat(parent.depth)}
                    {parent.title}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField
              label={translate("form.slug")}
              htmlFor="page-slug"
              helpText={translate("form.slugHint")}
            >
              <Input
                id="page-slug"
                name="slug"
                dir="ltr"
                value={slug}
                onChange={(event) => {
                  markDirty();
                  setSlug(event.target.value);
                }}
                disabled={kind !== "CONTENT"}
                maxLength={120}
                placeholder={translate("form.slugPlaceholder")}
              />
            </FormField>
            <FormField label={translate("form.sortOrder")} htmlFor="page-sort">
              <Input
                id="page-sort"
                name="sortOrder"
                type="number"
                min={0}
                max={10_000}
                value={sortOrder}
                onChange={(event) => {
                  markDirty();
                  setSortOrder(event.target.value);
                }}
              />
            </FormField>
          </div>

          <FormField label={translate("form.summary")} htmlFor="page-summary">
            <Input
              id="page-summary"
              name="summary"
              dir="auto"
              value={summary}
              onChange={(event) => {
                markDirty();
                setSummary(event.target.value);
              }}
              maxLength={300}
            />
          </FormField>

          <label className="flex w-fit items-center gap-2 text-sm">
            <Checkbox
              name="showInMenu"
              checked={showInMenu}
              onCheckedChange={(checked) => {
                markDirty();
                setShowInMenu(checked === true);
              }}
            />
            {translate("form.showInMenu")}
          </label>

          {kind === "CONTENT" ? (
            <div className="grid gap-1.5">
              <FormField
                label={translate("form.video")}
                htmlFor="page-video"
                helpText={translate("form.videoHint")}
              >
                <Input
                  id="page-video"
                  name="videoUrl"
                  dir="ltr"
                  value={videoUrl}
                  onChange={(event) => {
                    markDirty();
                    setVideoUrl(event.target.value);
                  }}
                  maxLength={300}
                  placeholder={translate("form.videoPlaceholder")}
                />
              </FormField>
              <InfoCallout tone="warning">
                {translate("form.videoWarning")}
              </InfoCallout>
            </div>
          ) : (
            <input type="hidden" name="videoUrl" value={videoUrl} />
          )}
        </div>
      </SectionCard>

      <SectionCard
        title={translate("sectionBodyTitle")}
        description={translate("sectionBodyDescription")}
        className="overflow-visible"
      >
        {kind === "CONTENT" ? (
          <FormField
            label={translate("form.body")}
            helpText={translate("form.bodyHint")}
          >
            {(controlProps) => (
              <MarkdownEditor
                key={`body-${syncKey}`}
                pageId={page.id}
                name="bodyMarkdown"
                defaultValue={bodyMarkdown}
                ariaLabel={translate("form.body")}
                ariaDescribedBy={controlProps["aria-describedby"]}
                onChange={(nextMarkdown) => {
                  setBodyMarkdown(nextMarkdown);
                  markDirty();
                }}
              />
            )}
          </FormField>
        ) : kind === "SCHEDULE" ? (
          <div className="grid gap-1">
            <p className="text-muted-foreground rounded-md border p-3 text-sm">
              {translate("form.scheduleNote")}
            </p>
            <input type="hidden" name="bodyMarkdown" value={bodyMarkdown} />
          </div>
        ) : (
          <input type="hidden" name="bodyMarkdown" value={bodyMarkdown} />
        )}
      </SectionCard>

      <SectionCard
        id="rules"
        className="scroll-mt-[calc(var(--app-header-height)+4rem)]"
      >
        <LearningRulesEditor
          key={`rules-${syncKey}`}
          disciplines={disciplines}
          initialRules={page.rules.map((rule) => ({
            disciplineId: rule.disciplineId,
            minimumBeltId: rule.minimumBeltId,
          }))}
          onDirtyChange={markDirty}
        />
      </SectionCard>

      <SectionCard
        id="grants"
        className="scroll-mt-[calc(var(--app-header-height)+4rem)]"
      >
        <LearningStudentGrantsEditor
          key={`grants-${syncKey}`}
          students={students}
          initialStudentIds={page.grantedStudentIds}
          onDirtyChange={markDirty}
        />
      </SectionCard>

      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {state && "ok" in state ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}

      <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4">
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          icon={<Save className="size-4" aria-hidden="true" />}
        >
          {isPending ? translate("form.saving") : translate("form.save")}
        </SubmitButton>
      </div>
      <ConfirmDialog
        open={pendingLeaveHref !== null}
        onOpenChange={(open) => {
          if (!open) setPendingLeaveHref(null);
        }}
        title={translate("unsavedLeaveTitle")}
        description={translate("unsavedLeave")}
        confirmLabel={translate("unsavedLeaveConfirm")}
        variant="default"
        onConfirm={() => {
          const href = pendingLeaveHref;
          setPendingLeaveHref(null);
          if (!href) return;
          setDirty(false);
          if (href.startsWith("/")) {
            router.push(href);
          } else {
            window.location.assign(href);
          }
        }}
      />
    </ActionForm>
  );
}
