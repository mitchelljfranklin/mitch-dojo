import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ExternalLink, LogOut, UserRound } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { learnerSignOutAction } from "@/lib/actions/learner-auth";
import { getLearnerSession } from "@/lib/learner-auth";
import {
  getLearnerAccountById,
  getLearnerAccountScope,
} from "@/lib/db/learners";

import { ChangePasswordForm } from "./change-password-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Learner.account");
  return {
    title: translate("title"),
    robots: { index: false, follow: false },
  };
}

export default async function LearnerAccountPage() {
  const session = await getLearnerSession();
  if (!session) {
    redirect("/learn/login");
  }

  const translate = await getTranslations("Learner.account");
  const formatter = await getFormatter();
  const [account, scope] = await Promise.all([
    getLearnerAccountById(session.accountId),
    getLearnerAccountScope(session.accountId),
  ]);
  if (!account) {
    redirect("/learn/login");
  }
  const hasPassword = Boolean(account.passwordHash);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={UserRound}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <div className="grid gap-6 md:grid-cols-2 md:items-start">
        <div className="flex flex-col gap-6">
          <SectionCard title={translate("profileTitle")}>
            <div className="flex flex-col gap-4 text-sm">
              <dl className="grid gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {translate("email")}
                  </dt>
                  <dd className="min-w-0 font-medium break-words" dir="auto">
                    {account.email}
                  </dd>
                </div>
                {account.name ? (
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-muted-foreground">
                      {translate("name")}
                    </dt>
                    <dd className="min-w-0 font-medium break-words" dir="auto">
                      {account.name}
                    </dd>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {translate("passwordStatus")}
                  </dt>
                  <dd>
                    <Badge
                      variant="secondary"
                      className={
                        hasPassword
                          ? "bg-success/10 text-success-text text-xs"
                          : "bg-muted text-muted-foreground text-xs"
                      }
                    >
                      {hasPassword
                        ? translate("passwordSet")
                        : translate("passwordLinkOnly")}
                    </Badge>
                  </dd>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {translate("lastSignIn")}
                  </dt>
                  <dd className="text-muted-foreground">
                    {account.lastLoginAt
                      ? formatter.dateTime(account.lastLoginAt, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : translate("lastSignInNever")}
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <Link href="/portal">
                    <ExternalLink className="size-4" aria-hidden="true" />
                    {translate("openPortal")}
                  </Link>
                </Button>
                <form action={learnerSignOutAction}>
                  <Button type="submit" size="sm" variant="outline">
                    <LogOut className="size-4" aria-hidden="true" />
                    {translate("signOut")}
                  </Button>
                </form>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title={translate("membersTitle")}
            description={translate("membersSubtitle")}
          >
            <div className="flex flex-col gap-3">
              <p className="text-muted-foreground text-sm" dir="auto">
                {scope.householdNames.length > 0
                  ? translate("membersHouseholdContext", {
                      households: scope.householdNames.join(", "),
                    })
                  : translate("membersDirectContext")}
              </p>
              {scope.students.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {translate("noMembers")}
                </p>
              ) : (
                <ul className="divide-y rounded-lg border text-sm">
                  {scope.students.map((student) => (
                    <li
                      key={student.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                    >
                      <span dir="auto">
                        {student.firstName} {student.lastName}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        {student.relationship === "SELF"
                          ? translate("relationshipSelf")
                          : translate("relationshipGuardian")}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </SectionCard>
        </div>

        <SectionCard
          title={translate("passwordTitle")}
          description={translate("passwordSubtitle")}
        >
          <ChangePasswordForm hasPassword={hasPassword} />
        </SectionCard>
      </div>
    </div>
  );
}
