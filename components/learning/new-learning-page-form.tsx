"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
}: {
  parents: ParentOption[];
  defaultParentId: string;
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

  return (
    <ActionForm
      action={formAction}
      className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1fr)_auto] sm:items-end"
    >
      <div className="grid gap-1">
        <Label htmlFor="new-page-title">{translate("form.title")}</Label>
        <Input
          id="new-page-title"
          name="title"
          dir="auto"
          required
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus={Boolean(defaultParentId)}
          placeholder={translate("form.titlePlaceholder")}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="new-page-kind">{translate("form.kind")}</Label>
        <select
          id="new-page-kind"
          name="kind"
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
          value={kind}
          onChange={(event) => setKind(event.target.value)}
        >
          <option value="CONTENT">{translate("form.kindContent")}</option>
          <option value="GROUP">{translate("form.kindGroup")}</option>
          <option value="SCHEDULE">{translate("form.kindSchedule")}</option>
        </select>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="new-page-parent">{translate("form.parent")}</Label>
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
      </div>
      <SubmitButton
        type="submit"
        pending={isPending}
        disabled={isPending}
        icon={<Plus className="size-4" aria-hidden="true" />}
      >
        {isPending ? translate("form.creating") : translate("newPage")}
      </SubmitButton>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm sm:col-span-4" role="alert">
          {state.error}
        </p>
      ) : null}
    </ActionForm>
  );
}
