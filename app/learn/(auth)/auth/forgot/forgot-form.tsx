"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import {
  requestLearnerPasswordResetAction,
  type LearnerAuthState,
} from "@/lib/actions/learner-auth";

export function ForgotPasswordForm() {
  const translate = useTranslations("Learner.forgot");
  const [state, formAction, isPending] = useActionState<
    LearnerAuthState,
    FormData
  >(requestLearnerPasswordResetAction, undefined);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-3">
      <FormField label={translate("email")} htmlFor="forgot-email">
        <Input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </FormField>
      {state && "error" in state ? (
        <div role="alert">
          <InfoCallout tone="warning">{state.error}</InfoCallout>
        </div>
      ) : null}
      {state && "ok" in state ? (
        <div role="status">
          <InfoCallout tone="info">{state.message}</InfoCallout>
        </div>
      ) : null}
      <SubmitButton
        type="submit"
        pending={isPending}
        icon={<Send className="size-4" aria-hidden="true" />}
      >
        {isPending ? translate("sending") : translate("send")}
      </SubmitButton>
    </ActionForm>
  );
}
