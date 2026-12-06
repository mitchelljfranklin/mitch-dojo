"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  acceptLearnerInviteAction,
  type LearnerAuthState,
} from "@/lib/actions/learner-auth";

type InviteAcceptFormProps = {
  mode: "create" | "link";
  token: string;
  defaultName: string;
};

export function InviteAcceptForm({
  mode,
  token,
  defaultName,
}: InviteAcceptFormProps) {
  const translate = useTranslations("Learner.invite");
  const [state, formAction, isPending] = useActionState<
    LearnerAuthState,
    FormData
  >(acceptLearnerInviteAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      {mode === "create" ? (
        <>
          <div className="grid gap-2">
            <Label htmlFor="invite-name">{translate("name")}</Label>
            <Input
              id="invite-name"
              name="name"
              defaultValue={defaultName}
              maxLength={120}
              autoComplete="name"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="invite-password">{translate("password")}</Label>
            <Input
              id="invite-password"
              name="password"
              type="password"
              minLength={12}
              autoComplete="new-password"
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="invite-confirm">
              {translate("confirmPassword")}
            </Label>
            <Input
              id="invite-confirm"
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
        </>
      ) : null}

      {state && "error" in state ? (
        <p className="text-destructive text-sm" role="alert">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" disabled={isPending}>
        {isPending
          ? translate("accepting")
          : mode === "create"
            ? translate("accept")
            : translate("link")}
      </Button>
    </form>
  );
}
