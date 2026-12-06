"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  changeLearnerPasswordAction,
  type LearnerAuthState,
} from "@/lib/actions/learner-auth";

export function ChangePasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const translate = useTranslations("Learner.account");
  const [state, formAction, isPending] = useActionState<
    LearnerAuthState,
    FormData
  >(changeLearnerPasswordAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {hasPassword ? (
        <div className="grid gap-2">
          <Label htmlFor="current-password">
            {translate("currentPassword")}
          </Label>
          <Input
            id="current-password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          {translate("passwordSubtitle")}
        </p>
      )}
      <div className="grid gap-2">
        <Label htmlFor="new-password">{translate("newPassword")}</Label>
        <Input
          id="new-password"
          name="newPassword"
          type="password"
          minLength={12}
          autoComplete="new-password"
          required
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="confirm-password">{translate("confirmPassword")}</Label>
        <Input
          id="confirm-password"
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
      {state && "ok" in state ? (
        <p className="text-success text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <div>
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? translate("saving") : translate("savePassword")}
        </Button>
      </div>
    </form>
  );
}
