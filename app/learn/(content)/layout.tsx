import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ExternalLink, LogOut, UserRound } from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { LearningChildSwitcher } from "@/components/learning/learning-child-switcher";
import { LearningMobileNav } from "@/components/learning/learning-mobile-nav";
import { LearningNav } from "@/components/learning/learning-nav";
import { Button } from "@/components/ui/button";
import { learnerSignOutAction } from "@/lib/actions/learner-auth";
import { getLearningMenu } from "@/lib/db/learning";
import { getLearningContext } from "@/lib/learning/context";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function LearningContentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const context = await getLearningContext();
  if (!context) redirect("/learn/login");
  if (!context.activeStudentId) redirect("/learn/account");

  const [menu, translateAccount] = await Promise.all([
    getLearningMenu(context.activeStudentId),
    getTranslations("Learner.account"),
  ]);

  return (
    <div className="min-h-svh">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 p-4">
          <Link
            href="/learn"
            className="focus-visible:ring-ring/50 shrink-0 rounded-sm outline-none focus-visible:ring-2"
          >
            <BrandMark />
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <div className="md:hidden">
              <LearningMobileNav>
                <LearningNav nodes={menu} />
              </LearningMobileNav>
            </div>
            <LearningChildSwitcher
              students={context.students}
              activeStudentId={context.activeStudentId}
            />
            <LocaleSwitcher />
            <Button asChild size="sm" variant="outline">
              <Link href="/portal">
                <ExternalLink className="size-4" aria-hidden="true" />
                {translateAccount("openPortal")}
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/learn/account">
                <UserRound className="size-4" aria-hidden="true" />
                {translateAccount("title")}
              </Link>
            </Button>
            <form action={learnerSignOutAction}>
              <Button type="submit" size="sm" variant="outline">
                <LogOut className="size-4" aria-hidden="true" />
                {translateAccount("signOut")}
              </Button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 p-4 md:grid-cols-[220px_minmax(0,1fr)] md:items-start">
        <aside className="hidden md:sticky md:top-4 md:block md:max-h-[calc(100vh-2rem)] md:self-start md:overflow-y-auto md:border-e md:pe-4">
          <LearningNav nodes={menu} />
        </aside>
        <main id="main-content" className="min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
