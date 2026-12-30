"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { PASSWORD_MAX_LENGTH } from "@/lib/schemas/limits";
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
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state && "ok" in state) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm
      ref={formRef}
      action={formAction}
      className="flex flex-col gap-3"
    >
      {hasPassword ? (
        <FormField
          label={translate("currentPassword")}
          htmlFor="current-password"
        >
          <Input
            id="current-password"
            name="currentPassword"
            type="password"
            maxLength={PASSWORD_MAX_LENGTH}
            autoComplete="current-password"
            required
          />
        </FormField>
      ) : (
        <p className="text-muted-foreground text-sm">
          {translate("passwordNotSet")}
        </p>
      )}
      <FormField label={translate("newPassword")} htmlFor="new-password">
        <Input
          id="new-password"
          name="newPassword"
          type="password"
          minLength={12}
          maxLength={PASSWORD_MAX_LENGTH}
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
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="new-password"
          required
        />
      </FormField>
      <p className="text-muted-foreground text-xs">
        {translate("passwordHint")}
      </p>
      {state && "error" in state ? (
        <div role="alert">
          <InfoCallout tone="warning">{state.error}</InfoCallout>
        </div>
      ) : null}
      {state && "ok" in state ? (
        <div role="status">
          <InfoCallout tone="info">{state.message}</InfoCallout>
        </div>
      ) : null}
      <div>
        <SubmitButton
          type="submit"
          size="sm"
          pending={isPending}
          icon={<Save className="size-4" aria-hidden="true" />}
        >
          {isPending ? translate("saving") : translate("savePassword")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
