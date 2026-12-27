"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";

import { createInitialAdmin, type SetupState } from "./actions";

const initialState: SetupState = undefined;

export function SetupForm() {
  const translate = useTranslations("Auth.setup");
  const [state, formAction, isPending] = useActionState(
    createInitialAdmin,
    initialState,
  );

  return (
    <form action={formAction} className="grid gap-4">
      <FormField label={translate("fullName")} htmlFor="name">
        <Input id="name" name="name" autoComplete="name" required />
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
          required
        />
      </FormField>
      {state?.error ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <UserPlus className="size-4" aria-hidden="true" />
        )}
        {isPending ? translate("submitting") : translate("submit")}
      </Button>
    </form>
  );
}
