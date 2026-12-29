import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { InfoCallout } from "@/components/info-callout";
import { getLearnerSession } from "@/lib/learner-auth";
import { getLearnerSsoButtons } from "@/lib/learner-sso-buttons";
import { parseLearnerNext } from "@/lib/learning/next";
import { isLearningEnabled } from "@/lib/settings";
import { firstQueryParam, normalizeSearchParams } from "@/lib/query-params";

import { LearnAuthCard } from "../learn-auth-card";
import { LearnerLoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Learner.login");
  return {
    title: translate("title"),
    robots: { index: false, follow: false },
  };
}

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LearnerLoginPage({
  searchParams,
}: LoginPageProps) {
  const session = await getLearnerSession();
  const query = normalizeSearchParams(await searchParams);
  const rawNext = firstQueryParam(query.next);
  const next = parseLearnerNext(rawNext) ?? "";

  const learningEnabled = await isLearningEnabled();
  if (!learningEnabled) {
    if (session) {
      redirect("/portal");
    }
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      const first = firstQueryParam(value);
      if (first.length > 0) params.set(key, first);
    }
    const search = params.toString();
    redirect(search ? `/portal/sign-in?${search}` : "/portal/sign-in");
  }
  if (session && !next) {
    redirect("/learn");
  }

  const translate = await getTranslations("Learner.login");
  const ssoButtons = await getLearnerSsoButtons();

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
