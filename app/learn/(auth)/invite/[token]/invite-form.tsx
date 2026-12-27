"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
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
          <FormField label={translate("name")} htmlFor="invite-name">
            <Input
              id="invite-name"
              name="name"
              defaultValue={defaultName}
              maxLength={120}
              autoComplete="name"
            />
          </FormField>
          <FormField label={translate("password")} htmlFor="invite-password">
            <Input
              id="invite-password"
              name="password"
              type="password"
              minLength={12}
              autoComplete="new-password"
              required
            />
          </FormField>
          <FormField
            label={translate("confirmPassword")}
            htmlFor="invite-confirm"
          >
            <Input
              id="invite-confirm"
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
        </>
      ) : null}

      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="size-4" aria-hidden="true" />
        )}
        {isPending
          ? translate("accepting")
          : mode === "create"
            ? translate("accept")
            : translate("link")}
      </Button>
    </form>
  );
}
