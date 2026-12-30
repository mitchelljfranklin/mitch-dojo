"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { LogIn } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";

import { authenticate, type LoginState } from "./actions";
import { PASSWORD_MAX_LENGTH } from "@/lib/schemas/limits";

const initialState: LoginState = undefined;

export function LoginForm() {
  const translate = useTranslations("Auth.login");
  const [state, formAction, isPending] = useActionState(
    authenticate,
    initialState,
  );

  return (
    <ActionForm action={formAction} className="grid gap-4">
      <FormField label={translate("email")} htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </FormField>
      <FormField label={translate("password")} htmlFor="password">
        <Input
          id="password"
          name="password"
          type="password"
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="current-password"
          required
        />
      </FormField>
      {state?.error ? (
        <div role="alert">
          <InfoCallout tone="warning">{state.error}</InfoCallout>
        </div>
      ) : null}
      <SubmitButton
        type="submit"
        pending={isPending}
        icon={<LogIn className="size-4" aria-hidden="true" />}
      >
        {isPending ? translate("submitting") : translate("submit")}
      </SubmitButton>
    </ActionForm>
  );
}
