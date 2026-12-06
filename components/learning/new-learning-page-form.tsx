"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createLearningPageAction,
  type LearningActionState,
} from "@/lib/actions/learning";

type ParentOption = {
  id: string;
  title: string;
  parentId: string | null;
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

  return (
    <form
      action={formAction}
      className="grid gap-3 sm:grid-cols-[1fr_160px_1fr_auto] sm:items-end"
    >
      <div className="grid gap-1">
        <Label htmlFor="new-page-title">{translate("form.title")}</Label>
        <Input
          id="new-page-title"
          name="title"
          required
          maxLength={160}
          placeholder={translate("form.titlePlaceholder")}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="new-page-kind">{translate("form.kind")}</Label>
        <select
          id="new-page-kind"
          name="kind"
          className="border-input bg-background h-9 rounded-md border px-2 text-sm"
          defaultValue="CONTENT"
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
          className="border-input bg-background h-9 rounded-md border px-2 text-sm"
          defaultValue={defaultParentId}
        >
          <option value="">{translate("form.parentNone")}</option>
          {parents.map((parent) => (
            <option key={parent.id} value={parent.id}>
              {parent.title}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? translate("form.creating") : translate("newPage")}
      </Button>
      {state && "error" in state ? (
        <p className="text-destructive text-sm sm:col-span-4" role="alert">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
