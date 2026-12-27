"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { SectionCard } from "@/components/section-card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";

import { sendTestEmailAction, type SettingsActionState } from "./actions";

export function EmailTestForm() {
  const translate = useTranslations("Admin.email.test");
  const [state, formAction, isPending] = useActionState<
    SettingsActionState,
    FormData
  >(sendTestEmailAction, undefined);
  useActionFeedback(state);

  return (
    <SectionCard
      title={translate("title")}
      description={translate("description")}
    >
      <ActionForm action={formAction} className="flex flex-col gap-4">
        <div className="flex max-w-xl flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <FormField
              label={translate("recipient")}
              htmlFor="smtp-test-recipient"
            >
              <Input
                id="smtp-test-recipient"
                name="recipient"
                type="email"
                placeholder={translate("recipientPlaceholder")}
                required
              />
            </FormField>
          </div>
          <SubmitButton
            type="submit"
            variant="outline"
            pending={isPending}
            disabled={isPending}
            icon={<Send aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("sending") : translate("send")}
          </SubmitButton>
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
      </ActionForm>
    </SectionCard>
  );
}
