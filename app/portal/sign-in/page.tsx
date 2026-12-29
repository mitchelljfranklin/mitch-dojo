import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LogIn, LogOut } from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { InfoCallout } from "@/components/info-callout";
import { LearnerAuthCard } from "@/components/learner-auth-card";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { PortalSignInForm } from "@/components/portal-sign-in-form";
import { Button } from "@/components/ui/button";
import { learnerSignOutAction } from "@/lib/actions/learner-auth";
import { getLearnerSession } from "@/lib/learner-auth";
import { getLearnerSsoButtons } from "@/lib/learner-sso-buttons";
import { getPortalAccess } from "@/lib/portal-access";
import { firstQueryParam } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Portal");
  return {
    title: translate("signInTitle"),
    robots: { index: false, follow: false },
  };
}

type PortalSignInPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PortalSignInPage({
  searchParams,
}: PortalSignInPageProps) {
  const query = await searchParams;
  const rawNext = firstQueryParam(query.next);
  const next =
    (rawNext.startsWith("/learn") || rawNext.startsWith("/portal")) &&
    !rawNext.startsWith("//") &&
    !rawNext.startsWith("/portal/sign-in")
      ? rawNext
      : "/portal";
  const session = await getLearnerSession();
  let sessionWithoutAccess = false;
  if (session) {
    if (next !== "/portal") redirect(next);
    const access = await getPortalAccess(session);
    if (access) redirect("/portal");
    sessionWithoutAccess = true;
  }

  const translate = await getTranslations("Portal");
  const translateLearner = await getTranslations("Learner.login");
  const translateAccount = await getTranslations("Learner.account");
  const ssoButtons = await getLearnerSsoButtons();

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-svh w-full max-w-3xl flex-col p-4 sm:p-6"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <BrandMark />
        <LocaleSwitcher />
      </div>
      <LearnerAuthCard
        title={translate("signInTitle")}
        description={translate("signInDescription")}
      >
        <div className="flex flex-col gap-4">
          {sessionWithoutAccess && session ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm" dir="auto">
                {translateLearner("signedInAs", { email: session.email })}
              </p>
              <p className="text-muted-foreground text-sm">
                {translate("noMembersDescription")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <Link href="/learn/account">
                    <LogIn className="size-4" aria-hidden="true" />
                    {translateAccount("title")}
                  </Link>
                </Button>
                <form action={learnerSignOutAction}>
                  <input type="hidden" name="next" value="/portal/sign-in" />
                  <Button type="submit" size="sm" variant="outline">
                    <LogOut className="size-4" aria-hidden="true" />
                    {translateLearner("signOut")}
                  </Button>
                </form>
              </div>
            </div>
          ) : (
            <>
              {query.reset ? (
                <div role="status">
                  <InfoCallout tone="info">
                    {translateLearner("resetDone")}
                  </InfoCallout>
                </div>
              ) : null}
              {query.invited ? (
                <div role="status">
                  <InfoCallout tone="info">
                    {translateLearner("inviteDone")}
                  </InfoCallout>
                </div>
              ) : null}
              {query.error === "magic" ? (
                <div role="alert">
                  <InfoCallout tone="warning">
                    {translateLearner("magicInvalid")}
                  </InfoCallout>
                </div>
              ) : null}
              {query.error && query.error !== "magic" ? (
                <div role="alert">
                  <InfoCallout tone="warning">
                    {translateLearner("ssoFailed")}
                  </InfoCallout>
                </div>
              ) : null}
              <PortalSignInForm next={next} ssoButtons={ssoButtons} />
            </>
          )}
        </div>
      </LearnerAuthCard>
    </main>
  );
}
