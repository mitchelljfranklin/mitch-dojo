"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Send } from "lucide-react";

import { Link } from "@/components/ui/link";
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
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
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
            {isPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="size-4" aria-hidden="true" />
            )}
            {isPending ? translate("submitting") : translate("submit")}
          </Button>
        </>
      )}
      <Link href="/login" variant="muted" className="text-center text-xs">
        {translate("back")}
      </Link>
    </form>
  );
}
