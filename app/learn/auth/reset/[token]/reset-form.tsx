"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      <div className="grid gap-2">
        <Label htmlFor="reset-password">{translate("password")}</Label>
        <Input
          id="reset-password"
          name="password"
          type="password"
          minLength={12}
          autoComplete="new-password"
          required
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="reset-confirm">{translate("confirmPassword")}</Label>
        <Input
          id="reset-confirm"
          name="confirmPassword"
          type="password"
          minLength={12}
          autoComplete="new-password"
          required
        />
      </div>
      <p className="text-muted-foreground text-xs">
        {translate("passwordHint")}
      </p>
      {state && "error" in state ? (
        <p className="text-destructive text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={isPending}>
        {isPending ? translate("saving") : translate("save")}
      </Button>
    </form>
  );
}
