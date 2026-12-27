"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { KeyRound, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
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
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <FormField label={translate("password")} htmlFor="reset-password">
        <Input
          id="reset-password"
          name="password"
          type="password"
          minLength={12}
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
          autoComplete="new-password"
          required
        />
      </FormField>
      <p className="text-muted-foreground text-xs">
        {translate("passwordHint")}
      </p>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <KeyRound className="size-4" aria-hidden="true" />
        )}
        {isPending ? translate("saving") : translate("save")}
      </Button>
    </form>
  );
}
