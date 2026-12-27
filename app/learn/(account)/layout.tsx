import { LearnerHeader } from "@/components/learning/learner-header";
import { learnerSignOutAction } from "@/lib/actions/learner-auth";

export const dynamic = "force-dynamic";

export default function LearnerAccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-svh">
      <LearnerHeader active="account" signOutAction={learnerSignOutAction} />
      <main id="main-content" className="mx-auto w-full max-w-4xl p-4 sm:p-6">
        {children}
      </main>
    </div>
  );
}
