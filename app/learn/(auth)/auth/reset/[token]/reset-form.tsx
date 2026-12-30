"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { KeyRound } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { PASSWORD_MAX_LENGTH } from "@/lib/schemas/limits";
import {
  resetLearnerPasswordAction,
  type LearnerAuthState,
} from "@/lib/actions/learner-auth";

export function ResetPasswordForm({ token }: { token: string }) {
  const translate = useTranslations("Learner.reset");
  const [state, formAction, isPending] = useActionState<
    LearnerAuthState,
    FormData
  >(resetLearnerPasswordAction, undefined);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <FormField label={translate("password")} htmlFor="reset-password">
        <Input
          id="reset-password"
          name="password"
          type="password"
          minLength={12}
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="new-password"
          required
        />
      </FormField>
      <FormField label={translate("confirmPassword")} htmlFor="reset-confirm">
        <Input
          id="reset-confirm"
          name="confirmPassword"
          type="password"
          minLength={12}
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="new-password"
          required
        />
      </FormField>
      <p className="text-muted-foreground text-xs">
        {translate("passwordHint")}
      </p>
      {state && "error" in state ? (
        <div role="alert">
          <InfoCallout tone="warning">{state.error}</InfoCallout>
        </div>
      ) : null}
      <SubmitButton
        type="submit"
        pending={isPending}
        icon={<KeyRound className="size-4" aria-hidden="true" />}
      >
        {isPending ? translate("saving") : translate("save")}
      </SubmitButton>
    </ActionForm>
  );
}
