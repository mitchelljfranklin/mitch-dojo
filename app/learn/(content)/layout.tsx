import { redirect } from "next/navigation";

import { LearnerHeader } from "@/components/learning/learner-header";
import { LearnerIdleTimer } from "@/components/learner-idle-timer";
import { LearningChildSwitcher } from "@/components/learning/learning-child-switcher";
import { LearningMobileNav } from "@/components/learning/learning-mobile-nav";
import { LearningNav } from "@/components/learning/learning-nav";
import { learnerSignOutAction } from "@/lib/actions/learner-auth";
import { getLearningMenu } from "@/lib/db/learning";
import { getLearningContext } from "@/lib/learning/context";
import { getOperationsSettings, isLearningEnabled } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function LearningContentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [learningEnabled, { sessionTimeoutMinutes }] = await Promise.all([
    isLearningEnabled(),
    getOperationsSettings(),
  ]);
  if (!learningEnabled) redirect("/portal");
  const context = await getLearningContext();
  if (!context) redirect("/learn/login");
  if (!context.activeStudentId) redirect("/learn/account");

  const menu = await getLearningMenu(context.activeStudentId);

  return (
    <div className="min-h-svh">
      <LearnerIdleTimer timeoutMinutes={sessionTimeoutMinutes} />
      <LearnerHeader
        active="learning"
        signOutAction={learnerSignOutAction}
        leading={
          <div className="md:hidden">
            <LearningMobileNav>
              <LearningNav nodes={menu} />
            </LearningMobileNav>
          </div>
        }
        childSwitcher={
          <LearningChildSwitcher
            students={context.students}
            activeStudentId={context.activeStudentId}
          />
        }
      />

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
