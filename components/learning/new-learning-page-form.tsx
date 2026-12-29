"use client";

import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { focusNewLearningPageForm } from "@/components/learning/new-page-focus";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  createLearningPageAction,
  type LearningActionState,
} from "@/lib/actions/learning";

type ParentOption = {
  id: string;
  title: string;
  parentId: string | null;
  depth: number;
};

export function NewLearningPageForm({
  parents,
  defaultParentId,
  hasSchedulePage,
}: {
  parents: ParentOption[];
  defaultParentId: string;
  hasSchedulePage: boolean;
}) {
  const translate = useTranslations("AdminLearning");
  const [state, formAction, isPending] = useActionState<
    LearningActionState,
    FormData
  >(createLearningPageAction, undefined);
  // Controlled so a refused submit (e.g. a second schedule page) does not wipe
  // the title the author just typed.
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("CONTENT");
  const [parentId, setParentId] = useState(defaultParentId);
  const kindHintKey =
    kind === "GROUP"
      ? "form.kindHints.group"
      : kind === "SCHEDULE"
        ? "form.kindHints.schedule"
        : "form.kindHints.content";
  const scheduleTaken =
    hasSchedulePage ||
    (state !== undefined &&
      "error" in state &&
      state.error === translate("errors.scheduleExists"));

  useEffect(() => {
    if (!defaultParentId) return;
    let cancelled = false;
    let timeoutId: number | undefined;
    const title = document.getElementById("new-page-title");
    const focus = (onlyIfUnimportant: boolean) => {
      if (cancelled) return;
      const active = document.activeElement;
      if (
        onlyIfUnimportant &&
        active !== null &&
        active !== document.body &&
        active !== title
      ) {
        return;
      }
      focusNewLearningPageForm();
    };
    const frameId = window.requestAnimationFrame(() => {
      focus(false);
      timeoutId = window.setTimeout(() => focus(true), 60);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frameId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [defaultParentId]);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,13rem)_minmax(0,1fr)_auto] sm:items-end">
        <FormField label={translate("form.title")} htmlFor="new-page-title">
          <Input
            id="new-page-title"
            name="title"
            dir="auto"
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={translate("form.titlePlaceholder")}
          />
        </FormField>
        <FormField label={translate("form.kind")} htmlFor="new-page-kind">
          <select
            id="new-page-kind"
            name="kind"
            aria-describedby="new-page-kind-hint"
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            <option value="CONTENT">{translate("form.kindContent")}</option>
            <option value="GROUP">{translate("form.kindGroup")}</option>
            <option value="SCHEDULE" disabled={scheduleTaken}>
              {translate(
                scheduleTaken ? "form.kindScheduleTaken" : "form.kindSchedule",
              )}
            </option>
          </select>
        </FormField>
        <FormField label={translate("form.parent")} htmlFor="new-page-parent">
          <select
            id="new-page-parent"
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
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          icon={<Plus className="size-4" aria-hidden="true" />}
        >
          {isPending ? translate("form.creating") : translate("newPage")}
        </SubmitButton>
        <p
          id="new-page-kind-hint"
          className="text-muted-foreground flex flex-col gap-0.5 text-xs sm:col-span-3 sm:col-start-2"
        >
          <span>{translate(kindHintKey)}</span>
          {scheduleTaken ? (
            <span>{translate("form.scheduleDisabledHint")}</span>
          ) : null}
        </p>
      </div>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
    </ActionForm>
  );
}
