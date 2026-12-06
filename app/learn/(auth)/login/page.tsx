import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getLearnerSession } from "@/lib/learner-auth";
import { getSsoSettings } from "@/lib/settings";

import { LearnerLoginForm, type LearnerSsoButton } from "./login-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Learner.login");
  return {
    title: translate("title"),
    robots: { index: false, follow: false },
  };
}

async function enabledSsoButtons(): Promise<LearnerSsoButton[]> {
  const settings = await getSsoSettings();
  const buttons: LearnerSsoButton[] = [];

  if (
    settings.entraIdEnabled &&
    settings.entraIdClientId &&
    settings.entraIdSecretConfigured
  ) {
    buttons.push({ id: "microsoft-entra-id", label: "Microsoft" });
  }
  if (
    settings.googleEnabled &&
    settings.googleClientId &&
    settings.googleSecretConfigured
  ) {
    buttons.push({ id: "google", label: "Google" });
  }
  if (
    settings.oidcEnabled &&
    settings.oidcIssuer &&
    settings.oidcClientId &&
    settings.oidcSecretConfigured
  ) {
    buttons.push({ id: "oidc", label: settings.oidcName || "SSO" });
  }

  return buttons;
}

type LoginPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function LearnerLoginPage({
  searchParams,
}: LoginPageProps) {
  const session = await getLearnerSession();
  const query = await searchParams;
  const next = query.next ?? "";

  if (session && !next) {
    redirect("/portal");
  }

  const translate = await getTranslations("Learner.login");
  const ssoButtons = await enabledSsoButtons();

  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>{translate("title")}</CardTitle>
          <CardDescription>{translate("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          {query.reset ? (
            <p className="text-success mb-4 text-sm" role="status">
              {translate("resetDone")}
            </p>
          ) : null}
          {query.invited ? (
            <p className="text-success mb-4 text-sm" role="status">
              {translate("inviteDone")}
            </p>
          ) : null}
          {query.error === "magic" ? (
            <p className="text-destructive mb-4 text-sm" role="alert">
              {translate("magicInvalid")}
            </p>
          ) : null}
          {query.error && query.error !== "magic" ? (
            <p className="text-destructive mb-4 text-sm" role="alert">
              {translate("ssoFailed")}
            </p>
          ) : null}

          <LearnerLoginForm
            next={next}
            ssoButtons={ssoButtons}
            signedInEmail={session?.email ?? null}
          />
        </CardContent>
      </Card>
    </div>
  );
}
