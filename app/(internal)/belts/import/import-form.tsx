"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Upload } from "lucide-react";

import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  importBeltHistoryAction,
  type BeltImportState,
} from "@/lib/actions/belts";
import { useActionFeedback } from "@/hooks/use-action-feedback";

export function BeltImportForm({
  disciplines,
}: {
  disciplines: { id: string; name: string }[];
}) {
  const translate = useTranslations("Belts.import");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [disciplineId, setDisciplineId] = useState(disciplines[0]?.id ?? "");
  const [state, formAction, isPending] = useActionState<
    BeltImportState,
    FormData
  >(importBeltHistoryAction, undefined);
  useActionFeedback(state);

  // React 19 resets the form after each action; keep the chosen discipline and
  // (on errors) the chosen file, clearing the file only after a successful run.
  useEffect(() => {
    if (state && "ok" in state && state.ok && fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [state]);

  return (
    <form
      action={formAction}
      onReset={(event) => event.preventDefault()}
      className="flex flex-col gap-3"
    >
      <FormField
        label={translate("discipline")}
        htmlFor="belt-import-discipline"
      >
        <select
          id="belt-import-discipline"
          name="disciplineId"
          required
          value={disciplineId}
          onChange={(event) => setDisciplineId(event.target.value)}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:outline-none"
        >
          {disciplines.map((discipline) => (
            <option key={discipline.id} value={discipline.id}>
              {discipline.name}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label={translate("csvFile")} htmlFor="belt-import-file">
        <Input
          ref={fileInputRef}
          id="belt-import-file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          required
          className="cursor-pointer"
        />
      </FormField>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {state && "ok" in state && state.ok ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <div>
        <SubmitButton
          pending={isPending}
          disabled={isPending}
          icon={<Upload aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("importing") : translate("submit")}
        </SubmitButton>
      </div>
    </form>
  );
}
