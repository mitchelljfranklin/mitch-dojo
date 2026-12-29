import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LogIn } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getLearnerSession } from "@/lib/learner-auth";
import { learnerSignOutAction } from "@/lib/actions/learner-auth";
import {
  findLearnerAccountByEmail,
  findLearnerInviteByToken,
} from "@/lib/db/learners";
import { isLearningEnabled } from "@/lib/settings";

import { LearnAuthCard } from "../../learn-auth-card";
import { InviteAcceptForm } from "./invite-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Learner.invite");
  return {
    title: translate("title"),
    robots: { index: false, follow: false },
  };
}

type InvitePageProps = {
  params: Promise<{ token: string }>;
};

export default async function LearnerInvitePage({ params }: InvitePageProps) {
  const { token } = await params;
  const translate = await getTranslations("Learner.invite");
  const invite = await findLearnerInviteByToken(token);
  const learningEnabled = await isLearningEnabled();
  const loginHref = learningEnabled ? "/learn/login" : "/portal/sign-in";

  if (!invite) {
    return (
      <LearnAuthCard title={translate("invalidTitle")}>
        <p className="text-muted-foreground text-sm">
          {translate("invalidBody")}
        </p>
        <Button asChild size="sm" className="mt-4 w-fit">
          <Link href={loginHref}>
            <LogIn className="size-4" aria-hidden="true" />
            {translate("goToLogin")}
          </Link>
        </Button>
      </LearnAuthCard>
    );
  }

  if (invite.acceptedAt) {
    return (
      <LearnAuthCard title={translate("usedTitle")}>
        <p className="text-muted-foreground text-sm">{translate("usedBody")}</p>
        <Button asChild size="sm" className="mt-4 w-fit">
          <Link href={loginHref}>
            <LogIn className="size-4" aria-hidden="true" />
            {translate("goToLogin")}
          </Link>
        </Button>
      </LearnAuthCard>
    );
  }

  if (invite.expiresAt < new Date()) {
    return (
      <LearnAuthCard title={translate("expiredTitle")}>
        <p className="text-muted-foreground text-sm">
          {translate("expiredBody")}
        </p>
      </LearnAuthCard>
    );
  }

  const session = await getLearnerSession();
  const scope =
    invite.studentName ?? invite.householdName ?? translate("yourFamily");
  const next = `/learn/invite/${encodeURIComponent(token)}`;

  return (
    <LearnAuthCard
      title={translate("joinTitle", { scope })}
      description={translate("joinSubtitle", { email: invite.email })}
    >
      {session ? (
        session.email.toLowerCase() === invite.email.toLowerCase() ? (
          <InviteAcceptForm
            mode="link"
            token={token}
            defaultName={session.name ?? invite.name ?? ""}
          />
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-muted-foreground text-sm" dir="auto">
              {translate("wrongAccount", { email: session.email })}
            </p>
            <form action={learnerSignOutAction}>
              <input type="hidden" name="next" value={next} />
              <Button type="submit" size="sm" variant="outline">
                <LogIn className="size-4" aria-hidden="true" />
                {translate("goToLogin")}
              </Button>
            </form>
          </div>
        )
      ) : (await findLearnerAccountByEmail(invite.email)) ? (
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground text-sm">
            {translate("accountExists")}
          </p>
          <Button asChild size="sm" className="w-fit">
            <Link href={`${loginHref}?next=${encodeURIComponent(next)}`}>
              <LogIn className="size-4" aria-hidden="true" />
              {translate("signInToAccept")}
            </Link>
          </Button>
        </div>
      ) : (
        <InviteAcceptForm
          mode="create"
          token={token}
          defaultName={invite.name ?? ""}
        />
      )}
    </LearnAuthCard>
  );
}
