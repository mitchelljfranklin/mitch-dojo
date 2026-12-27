"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";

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
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {state && "ok" in state ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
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
