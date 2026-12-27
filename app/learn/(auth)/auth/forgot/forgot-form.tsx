"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
    <form action={formAction} className="flex flex-col gap-3">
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
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Send className="size-4" aria-hidden="true" />
        )}
        {isPending ? translate("sending") : translate("send")}
      </Button>
    </form>
  );
}
