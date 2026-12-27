"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Upload } from "lucide-react";

import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  type MembershipActionState,
  importEnrollmentsAction,
} from "@/lib/actions/memberships";

export function EnrollmentImportForm() {
  const translate = useTranslations("Memberships.import");
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(importEnrollmentsAction, undefined);
  useActionFeedback(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state && "ok" in state && state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm
      ref={formRef}
      action={formAction}
      className="flex max-w-xl flex-col gap-3"
    >
      <FormField label={translate("csvFile")} htmlFor="enrollment-import-file">
        <Input
          id="enrollment-import-file"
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
      {state && "ok" in state && state.ok && state.message ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <div>
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          icon={<Upload aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("importing") : translate("submit")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
