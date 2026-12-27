"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { KeyRound, Save } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import {
  type ProfileState,
  changePasswordAction,
  updateProfileAction,
} from "@/lib/actions/profile";
import { useActionFeedback } from "@/hooks/use-action-feedback";

const initialState: ProfileState = undefined;

// Display name + email save, independent from the password card. No current
// password is needed for a profile-only save.
export function ProfileDetailsForm({
  name,
  email,
  hasLocalPassword,
}: {
  name: string;
  email: string;
  hasLocalPassword: boolean;
}) {
  const translate = useTranslations("Profile");
  const [state, formAction, isPending] = useActionState(
    updateProfileAction,
    initialState,
  );
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-4">
      {state ? (
        <div role={state.ok ? "status" : "alert"}>
          <InfoCallout tone={state.ok ? "info" : "warning"}>
            {state.message}
          </InfoCallout>
        </div>
      ) : null}
      <FormField label={translate("account.name")} htmlFor="name">
        <Input
          id="name"
          name="name"
          dir="auto"
          autoComplete="name"
          defaultValue={name}
          required
          maxLength={120}
        />
      </FormField>
      {hasLocalPassword ? (
        <FormField
          label={translate("account.email")}
          htmlFor="email"
          helpText={translate("account.emailHelp")}
        >
          <Input
            id="email"
            name="email"
            type="email"
            dir="auto"
            autoComplete="email"
            defaultValue={email}
            required
          />
        </FormField>
      ) : (
        <FormField
          label={translate("account.email")}
          htmlFor="email"
          helpText={translate("account.emailReadOnly")}
        >
          <Input
            id="email"
            name="email"
            type="email"
            dir="auto"
            defaultValue={email}
            readOnly
            aria-readonly="true"
            className="text-muted-foreground"
          />
        </FormField>
      )}
      <div>
        <SubmitButton
          type="submit"
          pending={isPending}
          icon={<Save className="size-4" aria-hidden="true" />}
        >
          {isPending ? translate("account.saving") : translate("account.save")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

// Password change: requires the current password, clears its three secrets on
// success while keeping the success status visible, and keeps the entered
// values on error.
export function ProfilePasswordForm({
  hasLocalPassword,
}: {
  hasLocalPassword: boolean;
}) {
  const translate = useTranslations("Profile");
  if (!hasLocalPassword) {
    return (
      <InfoCallout tone="neutral" title={translate("password.title")}>
        {translate("password.noLocal")}
      </InfoCallout>
    );
  }
  return <ProfilePasswordFormInner />;
}

function ProfilePasswordFormInner() {
  const translate = useTranslations("Profile");
  const [state, formAction, isPending] = useActionState(
    changePasswordAction,
    initialState,
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm
      ref={formRef}
      action={formAction}
      className="flex flex-col gap-4"
    >
      <FormField
        label={translate("password.current")}
        htmlFor="currentPassword"
      >
        <Input
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label={translate("password.new")}
          htmlFor="newPassword"
          helpText={translate("password.hint")}
        >
          <Input
            id="newPassword"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
          />
        </FormField>
        <FormField
          label={translate("password.confirm")}
          htmlFor="confirmNewPassword"
        >
          <Input
            id="confirmNewPassword"
            name="confirmNewPassword"
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
          />
        </FormField>
      </div>
      {state ? (
        <div role={state.ok ? "status" : "alert"}>
          <InfoCallout tone={state.ok ? "info" : "warning"}>
            {state.message}
          </InfoCallout>
        </div>
      ) : null}
      <div>
        <SubmitButton
          type="submit"
          pending={isPending}
          icon={<KeyRound className="size-4" aria-hidden="true" />}
        >
          {isPending
            ? translate("password.updating")
            : translate("password.submit")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
