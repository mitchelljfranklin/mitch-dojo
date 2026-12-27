"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

  return (
    <ActionForm action={formAction} className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{translate("account.title")}</CardTitle>
          <CardDescription>{translate("account.description")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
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
        </CardContent>
      </Card>

      {hasLocalPassword ? (
        <Card>
          <CardHeader>
            <CardTitle>{translate("password.title")}</CardTitle>
            <CardDescription>
              {translate("password.description")}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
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
                  '{translate("password.new")}{" "}\n                  <span className="text-muted-foreground font-normal">\n                    {translate("password.optional")}\n                  </span>'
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
          </CardContent>
        </Card>
      ) : (
        <p className="text-muted-foreground text-sm">
          {translate("password.noLocal")}
        </p>
      )}

      {state?.message && !state.ok ? (
        <p className="text-destructive text-sm" role="alert">
          {state.message}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? translate("saving") : translate("save")}
        </Button>
      </div>
    </ActionForm>
  );
}
