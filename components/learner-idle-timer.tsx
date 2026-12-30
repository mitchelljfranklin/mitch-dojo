"use client";

import { IdleTimer } from "@/components/idle-timer";
import { learnerSignOutAction } from "@/lib/actions/learner-auth";

export function LearnerIdleTimer({
  timeoutMinutes,
  signOutAction = learnerSignOutAction,
}: {
  timeoutMinutes: number;
  signOutAction?: () => void | Promise<unknown>;
}) {
  return (
    <IdleTimer
      timeoutMinutes={timeoutMinutes}
      refreshUrl="/api/learner-auth/session"
      timeoutAction={signOutAction}
    />
  );
}
