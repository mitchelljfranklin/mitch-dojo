import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { UserRound } from "lucide-react";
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
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <PageHeader
        icon={UserRound}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <SectionCard title={translate("profileTitle")}>
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{translate("email")}</span>
            <span>{account.email}</span>
          </div>
          {account.name ? (
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">{translate("name")}</span>
              <span>{account.name}</span>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-2">
            <Button asChild size="sm">
              <Link href="/portal">{translate("openPortal")}</Link>
            </Button>
            <form action={learnerSignOutAction}>
              <Button type="submit" size="sm" variant="outline">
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
          <ul className="flex flex-col gap-2 text-sm">
            {students.map((student) => (
              <li key={student.id}>
                {student.firstName} {student.lastName}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title={translate("passwordTitle")}
        description={translate("passwordSubtitle")}
      >
        <ChangePasswordForm hasPassword={Boolean(account.passwordHash)} />
      </SectionCard>
    </div>
  );
}
