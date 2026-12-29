import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LogIn } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { learnerMagicSignInAction } from "@/lib/actions/learner-auth";
import { isLearningEnabled } from "@/lib/settings";
import { firstQueryParam, normalizeSearchParams } from "@/lib/query-params";

import { LearnAuthCard } from "../../learn-auth-card";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Learner.magic");
  return {
    title: translate("title"),
    robots: { index: false, follow: false },
  };
}

type MagicPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LearnerMagicLinkPage({
  searchParams,
}: MagicPageProps) {
  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Learner.magic");
  const token = firstQueryParam(query.token);
  const next = firstQueryParam(query.next);
  const learningEnabled = await isLearningEnabled();
  const loginHref = learningEnabled ? "/learn/login" : "/portal/sign-in";

  return (
    <LearnAuthCard
      title={translate("title")}
      description={translate("subtitle")}
    >
      {!token ? (
        <div className="flex flex-col gap-3">
          <div role="alert">
            <InfoCallout tone="warning">{translate("invalid")}</InfoCallout>
          </div>
          <Button asChild size="sm" variant="outline" className="w-fit">
            <Link href={loginHref}>
              <LogIn className="size-4" aria-hidden="true" />
              {translate("back")}
            </Link>
          </Button>
        </div>
      ) : (
        <form action={learnerMagicSignInAction} className="flex flex-col gap-3">
          <input type="hidden" name="token" value={token} />
          <input
            type="hidden"
            name="next"
            value={next || (learningEnabled ? "/learn" : "/portal")}
          />
          <InfoCallout tone="info">{translate("hint")}</InfoCallout>
          <SubmitButton
            className="w-fit"
            icon={<LogIn className="size-4" aria-hidden="true" />}
          >
            {translate("continue")}
          </SubmitButton>
        </form>
      )}
    </LearnAuthCard>
  );
}
