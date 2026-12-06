"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
              {translate("signOut")}
            </Button>
          </form>
          <Button asChild size="sm">
            <Link href={next || "/portal"}>{translate("continue")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <div className="grid gap-2">
          <Label htmlFor="learner-email">{translate("email")}</Label>
          <Input
            id="learner-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="learner-password">{translate("password")}</Label>
          <Input
            id="learner-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        {state && "error" in state ? (
          <p className="text-destructive text-sm" role="alert">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" disabled={isPending}>
          {isPending ? translate("signingIn") : translate("signIn")}
        </Button>
        <div className="flex justify-end">
          <Link
            href="/learn/auth/forgot"
            className="text-muted-foreground text-xs underline"
          >
            {translate("forgot")}
          </Link>
        </div>
      </form>

      <details className="rounded-md border p-3">
        <summary className="cursor-pointer text-sm font-medium">
          {translate("magicTitle")}
        </summary>
        <form action={magicAction} className="mt-3 flex flex-col gap-3">
          <p className="text-muted-foreground text-xs">
            {translate("magicHint")}
          </p>
          <div className="grid gap-2">
            <Label htmlFor="learner-magic-email">{translate("email")}</Label>
            <Input
              id="learner-magic-email"
              name="email"
              type="email"
              autoComplete="email"
              value={magicEmail}
              onChange={(event) => setMagicEmail(event.target.value)}
              required
            />
          </div>
          {magicState && "error" in magicState ? (
            <p className="text-destructive text-sm" role="alert">
              {magicState.error}
            </p>
          ) : null}
          {magicState && "ok" in magicState ? (
            <p className="text-success text-sm" role="status">
              {magicState.message}
            </p>
          ) : null}
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            disabled={isMagicPending}
          >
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
                <Button type="submit" variant="outline" className="w-full">
                  {translate("sso", { provider: button.label })}
                </Button>
              </form>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
