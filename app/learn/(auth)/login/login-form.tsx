"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Loader2, LogIn, LogOut, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Link as TextLink } from "@/components/ui/link";
import { Separator } from "@/components/ui/separator";
import {
  learnerLoginAction,
  learnerSignOutAction,
  learnerSsoSignInAction,
  requestLearnerMagicLinkAction,
  type LearnerAuthState,
} from "@/lib/actions/learner-auth";

export type LearnerSsoButton = {
  id: string;
  label: string;
};

type LearnerLoginFormProps = {
  next: string;
  ssoButtons: LearnerSsoButton[];
  signedInEmail: string | null;
};

export function LearnerLoginForm({
  next,
  ssoButtons,
  signedInEmail,
}: LearnerLoginFormProps) {
  const translate = useTranslations("Learner.login");
  const [state, formAction, isPending] = useActionState<
    LearnerAuthState,
    FormData
  >(learnerLoginAction, undefined);
  const [magicState, magicAction, isMagicPending] = useActionState<
    LearnerAuthState,
    FormData
  >(requestLearnerMagicLinkAction, undefined);
  // A server-action submission resets uncontrolled fields; keep the typed
  // email so a failed sign-in does not force the learner to retype it.
  const [email, setEmail] = useState("");
  const [magicEmail, setMagicEmail] = useState("");

  if (signedInEmail) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          {translate("signedInAs", { email: signedInEmail })}
        </p>
        <div className="flex flex-wrap gap-2">
          <form action={learnerSignOutAction}>
            <Button type="submit" size="sm" variant="outline">
              <LogOut className="size-4" aria-hidden="true" />
              {translate("signOut")}
            </Button>
          </form>
          <Button asChild size="sm">
            <Link href={next || "/learn"}>
              <ArrowRight
                className="size-4 rtl:rotate-180"
                aria-hidden="true"
              />
              {translate("continue")}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <FormField label={translate("email")} htmlFor="learner-email">
          <Input
            id="learner-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </FormField>
        <FormField label={translate("password")} htmlFor="learner-password">
          <Input
            id="learner-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </FormField>
        {state && "error" in state ? (
          <p className="text-destructive-text text-sm" role="alert">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" disabled={isPending}>
          {isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <LogIn className="size-4" aria-hidden="true" />
          )}
          {isPending ? translate("signingIn") : translate("signIn")}
        </Button>
        <div className="flex justify-end">
          <TextLink
            href="/learn/auth/forgot"
            variant="muted"
            className="text-xs"
          >
            {translate("forgot")}
          </TextLink>
        </div>
      </form>

      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-medium">
          {translate("magicTitle")}
        </summary>
        <form action={magicAction} className="mt-3 flex flex-col gap-3">
          <p className="text-muted-foreground text-xs">
            {translate("magicHint")}
          </p>
          <FormField label={translate("email")} htmlFor="learner-magic-email">
            <Input
              id="learner-magic-email"
              name="email"
              type="email"
              autoComplete="email"
              value={magicEmail}
              onChange={(event) => setMagicEmail(event.target.value)}
              required
            />
          </FormField>
          {magicState && "error" in magicState ? (
            <p className="text-destructive-text text-sm" role="alert">
              {magicState.error}
            </p>
          ) : null}
          {magicState && "ok" in magicState ? (
            <p className="text-success-text text-sm" role="status">
              {magicState.message}
            </p>
          ) : null}
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            disabled={isMagicPending}
          >
            {isMagicPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="size-4" aria-hidden="true" />
            )}
            {isMagicPending ? translate("sending") : translate("magicSend")}
          </Button>
        </form>
      </details>

      {ssoButtons.length > 0 ? (
        <>
          <div className="flex items-center gap-3">
            <Separator className="flex-1" />
            <span className="text-muted-foreground text-xs">
              {translate("or")}
            </span>
            <Separator className="flex-1" />
          </div>
          <div className="flex flex-col gap-2">
            {ssoButtons.map((button) => (
              <form key={button.id} action={learnerSsoSignInAction}>
                <input type="hidden" name="provider" value={button.id} />
                <input type="hidden" name="next" value={next} />
                <SubmitButton
                  variant="outline"
                  className="w-full"
                  icon={<LogIn className="size-4" aria-hidden="true" />}
                >
                  {translate("sso", { provider: button.label })}
                </SubmitButton>
              </form>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
