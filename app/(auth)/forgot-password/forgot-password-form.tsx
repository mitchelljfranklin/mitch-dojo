"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import {
  type ForgotPasswordState,
  sendResetEmailAction,
} from "@/lib/actions/auth";

const initialState: ForgotPasswordState = undefined;

export function ForgotPasswordForm() {
  const translate = useTranslations("Auth.forgot");
  const [state, formAction, isPending] = useActionState(
    sendResetEmailAction,
    initialState,
  );

  return (
    <form action={formAction} className="grid gap-4">
      {state?.ok ? (
        <p className="text-success-text text-sm">{state.message}</p>
      ) : (
        <>
          <FormField label={translate("email")} htmlFor="email">
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </FormField>
          {state?.message ? (
            <p className="text-destructive-text text-sm" role="alert">
              {state.message}
            </p>
          ) : null}
          <Button type="submit" disabled={isPending}>
            {isPending ? translate("submitting") : translate("submit")}
          </Button>
        </>
      )}
      <Link
        href="/login"
        className="text-muted-foreground text-center text-xs hover:underline"
      >
        {translate("back")}
      </Link>
    </form>
  );
}
