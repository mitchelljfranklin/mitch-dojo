"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  requestLearnerPasswordResetAction,
  type LearnerAuthState,
} from "@/lib/actions/learner-auth";

export function ForgotPasswordForm() {
  const translate = useTranslations("Learner.forgot");
  const [state, formAction, isPending] = useActionState<
    LearnerAuthState,
    FormData
  >(requestLearnerPasswordResetAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-2">
        <Label htmlFor="forgot-email">{translate("email")}</Label>
        <Input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </div>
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
      <Button type="submit" disabled={isPending}>
        {isPending ? translate("sending") : translate("send")}
      </Button>
    </form>
  );
}
