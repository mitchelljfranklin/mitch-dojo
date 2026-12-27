import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { InfoCallout } from "@/components/info-callout";
import { getLearnerSession } from "@/lib/learner-auth";
import { getSsoSettings } from "@/lib/settings";

import { LearnAuthCard } from "../learn-auth-card";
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
  const rawNext = query.next ?? "";
  const next =
    (rawNext.startsWith("/learn") || rawNext.startsWith("/portal")) &&
    !rawNext.startsWith("//")
      ? rawNext
      : "";

  if (session && !next) {
    redirect("/learn");
  }

  const translate = await getTranslations("Learner.login");
  const ssoButtons = await enabledSsoButtons();

  return (
    <LearnAuthCard
      title={translate("title")}
      description={translate("subtitle")}
    >
      <div className="flex flex-col gap-4">
        {query.reset ? (
          <div role="status">
            <InfoCallout tone="info">{translate("resetDone")}</InfoCallout>
          </div>
        ) : null}
        {query.invited ? (
          <div role="status">
            <InfoCallout tone="info">{translate("inviteDone")}</InfoCallout>
          </div>
        ) : null}
        {query.error === "magic" ? (
          <div role="alert">
            <InfoCallout tone="warning">
              {translate("magicInvalid")}
            </InfoCallout>
          </div>
        ) : null}
        {query.error && query.error !== "magic" ? (
          <div role="alert">
            <InfoCallout tone="warning">{translate("ssoFailed")}</InfoCallout>
          </div>
        ) : null}
      </div>

      <LearnerLoginForm
        next={next}
        ssoButtons={ssoButtons}
        signedInEmail={session?.email ?? null}
      />
    </LearnAuthCard>
  );
}
