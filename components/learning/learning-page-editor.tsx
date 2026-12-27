"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { MarkdownContent } from "@/components/learning/markdown-content";
import { MarkdownEditor } from "@/components/learning/markdown-editor";
import { LearningRulesEditor } from "@/components/learning/learning-rules-editor";
import { LearningStudentGrantsEditor } from "@/components/learning/learning-student-grants-editor";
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
};

export function LearningPageEditor({
  page,
  disciplines,
  parents,
  students,
  canEdit,
}: {
  page: AdminLearningPage;
  disciplines: DisciplineOption[];
  parents: ParentOption[];
  students: StudentOption[];
  canEdit: boolean;
}) {
  const translate = useTranslations("AdminLearning");
  const [state, formAction, isPending] = useActionState<
    LearningActionState,
    FormData
  >(updateLearningPageAction, undefined);
  useActionFeedback(state);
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
  const [videoUrl, setVideoUrl] = useState(page.videoId ?? "");

  if (!canEdit) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-muted-foreground rounded-md border p-3 text-sm">
          {translate("readOnlyPublished")}
        </p>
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
    <ActionForm action={formAction} className="flex flex-col gap-6">
      <input type="hidden" name="pageId" value={page.id} />

      <div className="flex justify-end">
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          icon={<Save className="size-4" aria-hidden="true" />}
        >
          {isPending ? translate("form.saving") : translate("form.save")}
        </SubmitButton>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <FormField label={translate("form.title")} htmlFor="page-title">
          <Input
            id="page-title"
            name="title"
            dir="auto"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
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
            onChange={(event) => setMenuLabel(event.target.value)}
            maxLength={80}
          />
        </FormField>
        <FormField label={translate("form.kind")} htmlFor="page-kind">
          <select
            id="page-kind"
            name="kind"
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
            value={kind}
            onChange={(event) =>
              setKind(event.target.value as "CONTENT" | "GROUP" | "SCHEDULE")
            }
          >
            <option value="CONTENT">{translate("form.kindContent")}</option>
            <option value="GROUP">{translate("form.kindGroup")}</option>
            <option value="SCHEDULE">{translate("form.kindSchedule")}</option>
          </select>
        </FormField>
        <FormField label={translate("form.parent")} htmlFor="page-parent">
          <select
            id="page-parent"
            name="parentId"
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
            value={parentId}
            onChange={(event) => setParentId(event.target.value)}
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
            onChange={(event) => setSlug(event.target.value)}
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
            onChange={(event) => setSortOrder(event.target.value)}
          />
        </FormField>
      </div>

      <FormField label={translate("form.summary")} htmlFor="page-summary">
        <Input
          id="page-summary"
          name="summary"
          dir="auto"
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          maxLength={300}
        />
      </FormField>

      <label className="flex w-fit items-center gap-2 text-sm">
        <Checkbox
          name="showInMenu"
          checked={showInMenu}
          onCheckedChange={(checked) => setShowInMenu(checked === true)}
        />
        {translate("form.showInMenu")}
      </label>

      {kind === "CONTENT" ? (
        <FormField
          label={translate("form.body")}
          helpText={translate("form.bodyHint")}
        >
          {(controlProps) => (
            <MarkdownEditor
              pageId={page.id}
              name="bodyMarkdown"
              defaultValue={page.bodyMarkdown}
              ariaLabel={translate("form.body")}
              ariaDescribedBy={controlProps["aria-describedby"]}
            />
          )}
        </FormField>
      ) : kind === "SCHEDULE" ? (
        <div className="grid gap-1">
          <p className="text-muted-foreground rounded-md border p-3 text-sm">
            {translate("form.scheduleNote")}
          </p>
          <input type="hidden" name="bodyMarkdown" value={page.bodyMarkdown} />
        </div>
      ) : (
        <input type="hidden" name="bodyMarkdown" value={page.bodyMarkdown} />
      )}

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
              onChange={(event) => setVideoUrl(event.target.value)}
              maxLength={300}
              placeholder={translate("form.videoPlaceholder")}
            />
          </FormField>
          <InfoCallout tone="warning">
            {translate("form.videoWarning")}
          </InfoCallout>
        </div>
      ) : (
        <input type="hidden" name="videoUrl" value={page.videoId ?? ""} />
      )}

      <LearningRulesEditor
        disciplines={disciplines}
        initialRules={page.rules.map((rule) => ({
          disciplineId: rule.disciplineId,
          minimumBeltId: rule.minimumBeltId,
        }))}
      />

      <LearningStudentGrantsEditor
        students={students}
        initialStudentIds={page.grantedStudentIds}
      />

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
    </ActionForm>
  );
}
