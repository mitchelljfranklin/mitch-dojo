"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { KeyRound } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Link } from "@/components/ui/link";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { PASSWORD_MAX_LENGTH } from "@/lib/schemas/limits";
import {
  type ResetPasswordState,
  resetPasswordAction,
} from "@/lib/actions/auth";

const initialState: ResetPasswordState = undefined;

export function ResetPasswordForm({ token }: { token: string }) {
  const translate = useTranslations("Auth.reset");
  const [state, formAction, isPending] = useActionState(
    resetPasswordAction,
    initialState,
  );

  return (
    <ActionForm action={formAction} className="grid gap-4">
      <input type="hidden" name="token" value={token} />
      <FormField
        label={translate("newPassword")}
        htmlFor="password"
        helpText={translate("passwordHint")}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={PASSWORD_MAX_LENGTH}
          required
        />
      </FormField>
      <FormField label={translate("confirmPassword")} htmlFor="confirmPassword">
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={PASSWORD_MAX_LENGTH}
          required
        />
      </FormField>
      {state?.ok ? (
        <div role="status">
          <InfoCallout tone="info">{state.message}</InfoCallout>
        </div>
      ) : null}
      {!state?.ok && state?.message ? (
        <div role="alert">
          <InfoCallout tone="warning">{state.message}</InfoCallout>
        </div>
      ) : null}
      {!state?.ok ? (
        <>
          <SubmitButton
            type="submit"
            pending={isPending}
            icon={<KeyRound className="size-4" aria-hidden="true" />}
          >
            {isPending ? translate("submitting") : translate("submit")}
          </SubmitButton>
          <Link href="/login" variant="muted" className="text-center text-xs">
            {translate("back")}
          </Link>
        </>
      ) : null}
    </ActionForm>
  );
}
