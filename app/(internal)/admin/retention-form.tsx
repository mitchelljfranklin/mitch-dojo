"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { useActionFeedback } from "@/hooks/use-action-feedback";

type SettingsActionState = { ok: boolean; message: string } | undefined;

type RetentionAction = (
  state: SettingsActionState,
  formData: FormData,
) => Promise<SettingsActionState>;

type RetentionFormProps = {
  action: RetentionAction;
  fieldName: string;
  label: string;
  help: string;
  value: number;
};

// A single "keep N days" setting, embedded on the page of the feature whose
// data it prunes (audit log, email log).
export function RetentionForm({
  action,
  fieldName,
  label,
  help,
  value,
}: RetentionFormProps) {
  const translate = useTranslations("Common");
  const [state, formAction, isPending] = useActionState(action, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-4">
      <div className="max-w-md">
        <FormField label={label} htmlFor={fieldName} helpText={help}>
          <Input
            id={fieldName}
            name={fieldName}
            type="number"
            min={0}
            defaultValue={value}
            className="w-32"
          />
        </FormField>
      </div>
      {state && !state.ok ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.message}
        </p>
      ) : null}
      {state && state.ok ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4">
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          size="sm"
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("saving") : translate("save")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
