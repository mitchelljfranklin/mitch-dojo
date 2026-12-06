import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getLearnerSession } from "@/lib/learner-auth";
import { learnerSignOutAction } from "@/lib/actions/learner-auth";
import {
  findLearnerAccountByEmail,
  findLearnerInviteByToken,
} from "@/lib/db/learners";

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

  if (!invite) {
    return (
      <InviteCard title={translate("invalidTitle")}>
        <p className="text-muted-foreground text-sm">
          {translate("invalidBody")}
        </p>
        <Button asChild size="sm" className="mt-4">
          <Link href="/learn/login">{translate("goToLogin")}</Link>
        </Button>
      </InviteCard>
    );
  }

  if (invite.acceptedAt) {
    return (
      <InviteCard title={translate("usedTitle")}>
        <p className="text-muted-foreground text-sm">{translate("usedBody")}</p>
        <Button asChild size="sm" className="mt-4">
          <Link href="/learn/login">{translate("goToLogin")}</Link>
        </Button>
      </InviteCard>
    );
  }

  if (invite.expiresAt < new Date()) {
    return (
      <InviteCard title={translate("expiredTitle")}>
        <p className="text-muted-foreground text-sm">
          {translate("expiredBody")}
        </p>
      </InviteCard>
    );
  }

  const session = await getLearnerSession();
  const scope =
    invite.studentName ?? invite.householdName ?? translate("yourFamily");
  const next = `/learn/invite/${encodeURIComponent(token)}`;

  return (
    <InviteCard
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
            <p className="text-muted-foreground text-sm">
              {translate("wrongAccount", { email: session.email })}
            </p>
            <form action={learnerSignOutAction}>
              <input type="hidden" name="next" value={next} />
              <Button type="submit" size="sm" variant="outline">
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
          <Button asChild size="sm">
            <Link href={`/learn/login?next=${encodeURIComponent(next)}`}>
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
    </InviteCard>
  );
}

function InviteCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          {description ? (
            <CardDescription>{description}</CardDescription>
          ) : null}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </div>
  );
}
