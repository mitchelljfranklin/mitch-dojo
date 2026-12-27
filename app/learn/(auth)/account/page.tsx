import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ExternalLink, LogOut, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { learnerSignOutAction } from "@/lib/actions/learner-auth";
import { getLearnerSession } from "@/lib/learner-auth";
import {
  getLearnerAccountById,
  listAccessibleStudents,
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
  const [account, students] = await Promise.all([
    getLearnerAccountById(session.accountId),
    listAccessibleStudents(session.accountId),
  ]);
  if (!account) {
    redirect("/learn/login");
  }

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
            {students.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {translate("noMembers")}
              </p>
            ) : (
              <ul className="divide-y rounded-lg border text-sm">
                {students.map((student) => (
                  <li key={student.id} className="px-3 py-2" dir="auto">
                    {student.firstName} {student.lastName}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        <SectionCard
          title={translate("passwordTitle")}
          description={translate("passwordSubtitle")}
        >
          <ChangePasswordForm hasPassword={Boolean(account.passwordHash)} />
        </SectionCard>
      </div>
    </div>
  );
}
