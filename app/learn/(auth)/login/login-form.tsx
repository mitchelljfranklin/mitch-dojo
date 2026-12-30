"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, LogIn, LogOut, Send } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { InfoCallout } from "@/components/info-callout";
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
import type { LearnerSsoButton } from "@/lib/learner-sso-buttons";
import { PASSWORD_MAX_LENGTH } from "@/lib/schemas/limits";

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
  const [mode, setMode] = useState<"password" | "magic">("password");

  if (signedInEmail) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm" dir="auto">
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
      <div
        role="group"
        aria-label={translate("modeLabel")}
        className="grid gap-2 sm:grid-cols-2"
      >
        <Button
          type="button"
          size="sm"
          variant={mode === "password" ? "default" : "outline"}
          aria-pressed={mode === "password"}
          onClick={() => setMode("password")}
          className="h-auto min-h-8 py-1.5 leading-tight whitespace-normal"
        >
          {translate("modePassword")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "magic" ? "default" : "outline"}
          aria-pressed={mode === "magic"}
          onClick={() => setMode("magic")}
          className="h-auto min-h-8 py-1.5 leading-tight whitespace-normal"
        >
          {translate("modeMagic")}
        </Button>
      </div>

      {mode === "password" ? (
        <ActionForm action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="next" value={next} />
          <FormField label={translate("email")} htmlFor="learner-email">
            <Input
              id="learner-email"
              name="email"
              type="email"
              dir="auto"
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
              maxLength={PASSWORD_MAX_LENGTH}
              autoComplete="current-password"
              required
            />
          </FormField>
          {state && "error" in state ? (
            <div role="alert">
              <InfoCallout tone="warning">{state.error}</InfoCallout>
            </div>
          ) : null}
          <SubmitButton
            type="submit"
            pending={isPending}
            icon={<LogIn className="size-4" aria-hidden="true" />}
          >
            {isPending ? translate("signingIn") : translate("signIn")}
          </SubmitButton>
          <div className="flex justify-end">
            <TextLink
              href="/learn/auth/forgot"
              variant="muted"
              className="text-xs"
            >
              {translate("forgot")}
            </TextLink>
          </div>
        </ActionForm>
      ) : (
        <div className="flex flex-col gap-3">
          <InfoCallout tone="info">{translate("magicPurpose")}</InfoCallout>
          <ActionForm action={magicAction} className="flex flex-col gap-3">
            <input type="hidden" name="next" value={next} />
            <FormField label={translate("email")} htmlFor="learner-magic-email">
              <Input
                id="learner-magic-email"
                name="email"
                type="email"
                dir="auto"
                autoComplete="email"
                value={magicEmail}
                onChange={(event) => setMagicEmail(event.target.value)}
                required
              />
            </FormField>
            {magicState && "error" in magicState ? (
              <div role="alert">
                <InfoCallout tone="warning">{magicState.error}</InfoCallout>
              </div>
            ) : null}
            {magicState && "ok" in magicState ? (
              <div role="status">
                <InfoCallout tone="info">{magicState.message}</InfoCallout>
              </div>
            ) : null}
            <SubmitButton
              type="submit"
              pending={isMagicPending}
              icon={<Send className="size-4" aria-hidden="true" />}
            >
              {isMagicPending ? translate("sending") : translate("magicSend")}
            </SubmitButton>
          </ActionForm>
          <InfoCallout tone="neutral">{translate("magicNote")}</InfoCallout>
        </div>
      )}

      <InfoCallout tone="neutral">{translate("inviteNote")}</InfoCallout>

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
