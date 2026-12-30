import { LearnerHeader } from "@/components/learning/learner-header";
import { LearnerIdleTimer } from "@/components/learner-idle-timer";
import { learnerSignOutAction } from "@/lib/actions/learner-auth";
import { getLearnerSession } from "@/lib/learner-auth";
import { getOperationsSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function LearnerAccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, { sessionTimeoutMinutes }] = await Promise.all([
    getLearnerSession(),
    getOperationsSettings(),
  ]);
  return (
    <div className="min-h-svh">
      {session ? (
        <LearnerIdleTimer timeoutMinutes={sessionTimeoutMinutes} />
      ) : null}
      <LearnerHeader active="account" signOutAction={learnerSignOutAction} />
      <main id="main-content" className="mx-auto w-full max-w-4xl p-4 sm:p-6">
        {children}
      </main>
    </div>
  );
}
