"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2 } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { PASSWORD_MAX_LENGTH } from "@/lib/schemas/limits";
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
    <ActionForm action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      {mode === "create" ? (
        <>
          <FormField label={translate("name")} htmlFor="invite-name">
            <Input
              id="invite-name"
              name="name"
              dir="auto"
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
              maxLength={PASSWORD_MAX_LENGTH}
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
              maxLength={PASSWORD_MAX_LENGTH}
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
        <div role="alert">
          <InfoCallout tone="warning">{state.error}</InfoCallout>
        </div>
      ) : null}

      <SubmitButton
        type="submit"
        pending={isPending}
        icon={<CheckCircle2 className="size-4" aria-hidden="true" />}
      >
        {isPending
          ? translate("accepting")
          : mode === "create"
            ? translate("accept")
            : translate("link")}
      </SubmitButton>
    </ActionForm>
  );
}
