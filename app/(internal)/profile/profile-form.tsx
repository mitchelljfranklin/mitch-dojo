"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { KeyRound, Save, UserRound } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { SettingsSection } from "@/components/settings-section";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { type ProfileState, updateProfileAction } from "@/lib/actions/profile";
import { useActionFeedback } from "@/hooks/use-action-feedback";

const initialState: ProfileState = undefined;

type ProfileFormProps = {
  name: string;
  email: string;
  hasLocalPassword: boolean;
};

export function ProfileForm(props: ProfileFormProps) {
  const fingerprint = JSON.stringify(props);
  return <ProfileFormInner key={fingerprint} {...props} />;
}

function ProfileFormInner({ name, email, hasLocalPassword }: ProfileFormProps) {
  const translate = useTranslations("Profile");
  const [state, formAction, isPending] = useActionState(
    updateProfileAction,
    initialState,
  );
  useActionFeedback(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm
      ref={formRef}
      action={formAction}
      className="flex flex-col gap-6"
    >
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <SettingsSection
          icon={UserRound}
          title={translate("account.title")}
          description={translate("account.description")}
        >
          <div className="grid gap-4">
            <FormField label={translate("account.name")} htmlFor="name">
              <Input id="name" name="name" defaultValue={name} required />
            </FormField>
            <FormField label={translate("account.email")} htmlFor="email">
              <Input
                id="email"
                name="email"
                type="email"
                defaultValue={email}
                required={hasLocalPassword}
                readOnly={!hasLocalPassword}
                aria-readonly={!hasLocalPassword}
                className={
                  !hasLocalPassword ? "text-muted-foreground" : undefined
                }
              />
            </FormField>
          </div>
        </SettingsSection>

        {hasLocalPassword ? (
          <SettingsSection
            icon={KeyRound}
            title={translate("password.title")}
            description={translate("password.description")}
          >
            <div className="grid gap-4">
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
                  label={
                    <>
                      {translate("password.new")}{" "}
                      <span className="text-muted-foreground font-normal">
                        {translate("password.optional")}
                      </span>
                    </>
                  }
                  htmlFor="newPassword"
                >
                  <Input
                    id="newPassword"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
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
                  />
                </FormField>
              </div>
            </div>
          </SettingsSection>
        ) : (
          <InfoCallout tone="neutral" title={translate("password.title")}>
            {translate("password.noLocal")}
          </InfoCallout>
        )}
      </div>

      {state?.message && !state.ok ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.message}
        </p>
      ) : null}

      <div className="flex items-center justify-end gap-3">
        <SubmitButton
          type="submit"
          pending={isPending}
          icon={<Save className="size-4" aria-hidden="true" />}
        >
          {isPending ? translate("saving") : translate("save")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
