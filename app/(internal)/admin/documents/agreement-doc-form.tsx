"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Save } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { InfoCallout } from "@/components/info-callout";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { saveAgreementDocumentAction } from "../actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { MarkdownBodyField } from "./markdown-body-field";

type SettingsActionState =
  { ok: boolean; message: string; resetToken?: string } | undefined;

type AgreementDocFormProps = {
  documentId: string;
  title: string;
  bodyMarkdown: string;
  version: number;
  staleOnSaveCount?: number;
};

export function AgreementDocForm(props: AgreementDocFormProps) {
  const fingerprint = JSON.stringify(props);
  return <AgreementDocFormInner key={fingerprint} {...props} />;
}

function AgreementDocFormInner({
  documentId,
  title,
  bodyMarkdown,
  version,
  staleOnSaveCount = 0,
}: AgreementDocFormProps) {
  const translate = useTranslations("Admin.documents.form");
  const [state, formAction, isPending] = useActionState<
    SettingsActionState,
    FormData
  >(saveAgreementDocumentAction, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="documentId" value={documentId} />
      <InfoCallout tone={staleOnSaveCount > 0 ? "warning" : "info"}>
        {staleOnSaveCount > 0
          ? translate("staleWarning", {
              version: version + 1,
              count: staleOnSaveCount,
            })
          : translate("versionNotice", { version: version + 1 })}
      </InfoCallout>
      <FormField
        label={translate("title")}
        htmlFor={`title-${documentId}`}
        helpText={translate("titleHint")}
      >
        <Input
          id={`title-${documentId}`}
          name="title"
          dir="auto"
          defaultValue={title}
          maxLength={120}
          className="max-w-md"
        />
      </FormField>
      <MarkdownBodyField
        id={`body-${documentId}`}
        name="bodyMarkdown"
        label={translate("body")}
        defaultValue={bodyMarkdown}
        rows={10}
        hint={
          <p className="text-muted-foreground text-xs">
            {translate.rich("bodyHint", {
              version: version + 1,
              strong: (chunks) => <strong>{chunks}</strong>,
            })}
          </p>
        }
      />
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
      <div className="border-border/60 flex justify-end border-t pt-4">
        <SubmitButton
          type="submit"
          size="sm"
          pending={isPending}
          disabled={isPending}
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending
            ? translate("saving")
            : translate("saveVersion", { version: version + 1 })}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function AddDocumentForm() {
  const translate = useTranslations("Admin.documents.form");
  const [state, formAction, isPending] = useActionState<
    SettingsActionState,
    FormData
  >(saveAgreementDocumentAction, undefined);
  useActionFeedback(state);

  const resetKey =
    state && "resetToken" in state && state.resetToken
      ? state.resetToken
      : "new-document";
  return (
    <ActionForm
      key={resetKey}
      action={formAction}
      className="flex flex-col gap-4"
    >
      <FormField label={translate("title")} htmlFor="new-document-title">
        <Input
          id="new-document-title"
          name="title"
          dir="auto"
          required
          maxLength={120}
          placeholder={translate("newTitlePlaceholder")}
          className="max-w-md"
        />
      </FormField>
      <MarkdownBodyField
        id="new-document-body"
        name="bodyMarkdown"
        label={translate("body")}
        rows={6}
      />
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
      <div className="border-border/60 flex justify-end border-t pt-4">
        <SubmitButton
          type="submit"
          size="sm"
          variant="secondary"
          pending={isPending}
          disabled={isPending}
          icon={<Plus aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("adding") : translate("add")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
