"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Link } from "@/components/ui/link";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import {
  type ForgotPasswordState,
  sendResetEmailAction,
} from "@/lib/actions/auth";

const initialState: ForgotPasswordState = undefined;

export function ForgotPasswordForm() {
  const translate = useTranslations("Auth.forgot");
  const [state, formAction, isPending] = useActionState(
    sendResetEmailAction,
    initialState,
  );

  return (
    <ActionForm action={formAction} className="grid gap-4">
      {state?.ok ? (
        <div role="status">
          <InfoCallout tone="info">{state.message}</InfoCallout>
        </div>
      ) : (
        <>
          <FormField label={translate("email")} htmlFor="email">
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </FormField>
          {state?.message ? (
            <div role="alert">
              <InfoCallout tone="warning">{state.message}</InfoCallout>
            </div>
          ) : null}
          <SubmitButton
            type="submit"
            pending={isPending}
            icon={<Send className="size-4" aria-hidden="true" />}
          >
            {isPending ? translate("submitting") : translate("submit")}
          </SubmitButton>
        </>
      )}
      <Link href="/login" variant="muted" className="text-center text-xs">
        {translate("back")}
      </Link>
    </ActionForm>
  );
}
