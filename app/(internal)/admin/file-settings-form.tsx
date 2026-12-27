"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { formatExtensionList } from "@/lib/settings/file-settings";

import { saveFileSettingsAction } from "./actions";

type FileSettingsFormProps = {
  maxUploadMb: number;
  allowedExtensions: string[];
};

export function FileSettingsForm(props: FileSettingsFormProps) {
  const fingerprint = JSON.stringify(props);
  return <FileSettingsFormInner key={fingerprint} {...props} />;
}

function FileSettingsFormInner({
  maxUploadMb,
  allowedExtensions,
}: FileSettingsFormProps) {
  const translate = useTranslations("Admin.storage.file");
  const [state, formAction, isPending] = useActionState(
    saveFileSettingsAction,
    undefined,
  );
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-4">
      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <FormField
          label={translate("maxUploadMb")}
          htmlFor="files-max-upload-mb"
          helpText={translate("maxUploadMbHint")}
        >
          <Input
            id="files-max-upload-mb"
            name="maxUploadMb"
            type="number"
            min={1}
            max={200}
            defaultValue={maxUploadMb}
          />
        </FormField>
        <FormField
          label={translate("allowedExtensions")}
          htmlFor="files-allowed-extensions"
          helpText={translate("allowedExtensionsHint")}
        >
          <Input
            id="files-allowed-extensions"
            name="allowedExtensions"
            defaultValue={formatExtensionList(allowedExtensions)}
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
      <div className="border-border/60 flex items-center justify-end border-t pt-4">
        <SubmitButton
          type="submit"
          size="sm"
          pending={isPending}
          disabled={isPending}
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("saving") : translate("save")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
