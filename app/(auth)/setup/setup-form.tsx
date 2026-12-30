"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { UserPlus } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";

import { createInitialAdmin, type SetupState } from "./actions";
import { PASSWORD_MAX_LENGTH } from "@/lib/schemas/limits";

const initialState: SetupState = undefined;

export function SetupForm() {
  const translate = useTranslations("Auth.setup");
  const [state, formAction, isPending] = useActionState(
    createInitialAdmin,
    initialState,
  );

  return (
    <ActionForm action={formAction} className="grid gap-4">
      <FormField label={translate("fullName")} htmlFor="name">
        <Input id="name" name="name" dir="auto" autoComplete="name" required />
      </FormField>
      <FormField label={translate("email")} htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </FormField>
      <FormField
        label={translate("password")}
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
      {state?.error ? (
        <div role="alert">
          <InfoCallout tone="warning">{state.error}</InfoCallout>
        </div>
      ) : null}
      <SubmitButton
        type="submit"
        pending={isPending}
        icon={<UserPlus className="size-4" aria-hidden="true" />}
      >
        {isPending ? translate("submitting") : translate("submit")}
      </SubmitButton>
    </ActionForm>
  );
}
