"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { saveSignInSecuritySettings } from "./actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";

type SignInSecurityFormProps = {
  loginRateLimitPerMin: number;
  sessionTimeoutMinutes: number;
  passwordResetPerMin: number;
  breakGlassPerMin: number;
};

export function SignInSecurityForm({
  loginRateLimitPerMin,
  sessionTimeoutMinutes,
  passwordResetPerMin,
  breakGlassPerMin,
}: SignInSecurityFormProps) {
  const translate = useTranslations("Admin.signIn.sessions");
  const [state, action, isPending] = useActionState(
    saveSignInSecuritySettings,
    undefined,
  );
  useActionFeedback(state);

  return (
    <form action={action} className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label={translate("loginRateLimit")}
          htmlFor="loginRateLimit"
          helpText={translate("loginRateLimitHint")}
        >
          <Input
            id="loginRateLimit"
            name="loginRateLimit"
            type="number"
            min={1}
            defaultValue={loginRateLimitPerMin}
            className="w-32"
          />
        </FormField>

        <FormField
          label={translate("sessionTimeout")}
          htmlFor="sessionTimeoutMinutes"
          helpText={translate("sessionTimeoutHint")}
        >
          <Input
            id="sessionTimeoutMinutes"
            name="sessionTimeoutMinutes"
            type="number"
            min={0}
            defaultValue={sessionTimeoutMinutes}
            className="w-32"
          />
        </FormField>

        <FormField
          label={translate("passwordReset")}
          htmlFor="passwordResetPerMin"
          helpText={translate("passwordResetHint")}
        >
          <Input
            id="passwordResetPerMin"
            name="passwordResetPerMin"
            type="number"
            min={1}
            defaultValue={passwordResetPerMin}
            className="w-32"
          />
        </FormField>

        <FormField
          label={translate("breakGlass")}
          htmlFor="breakGlassPerMin"
          helpText={translate("breakGlassHint")}
        >
          <Input
            id="breakGlassPerMin"
            name="breakGlassPerMin"
            type="number"
            min={1}
            defaultValue={breakGlassPerMin}
            className="w-32"
          />
        </FormField>
      </div>

      <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4">
        <Button type="submit" disabled={isPending} size="sm">
          <Save aria-hidden="true" className="size-4" />
          {isPending ? translate("saving") : translate("save")}
        </Button>
      </div>
    </form>
  );
}
