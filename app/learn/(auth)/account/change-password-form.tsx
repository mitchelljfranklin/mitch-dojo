"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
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
        <FormField
          label={translate("currentPassword")}
          htmlFor="current-password"
        >
          <Input
            id="current-password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
          />
        </FormField>
      ) : (
        <p className="text-muted-foreground text-sm">
          {translate("passwordSubtitle")}
        </p>
      )}
      <FormField label={translate("newPassword")} htmlFor="new-password">
        <Input
          id="new-password"
          name="newPassword"
          type="password"
          minLength={12}
          autoComplete="new-password"
          required
        />
      </FormField>
      <FormField
        label={translate("confirmPassword")}
        htmlFor="confirm-password"
      >
        <Input
          id="confirm-password"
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
      {state && "ok" in state ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <div>
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          {isPending ? translate("saving") : translate("savePassword")}
        </Button>
      </div>
    </form>
  );
}
