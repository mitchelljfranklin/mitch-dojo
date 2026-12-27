export const SCHEDULER_TICK_MINUTES = 5;

export function computeNextSchedulerRun(
  lastRunIso: string | null,
  internalSchedulerEnabled: boolean,
): Date | null {
  if (!internalSchedulerEnabled) return null;
  if (!lastRunIso) return null;
  const lastRun = new Date(lastRunIso);
  if (Number.isNaN(lastRun.getTime())) return null;
  return new Date(lastRun.getTime() + SCHEDULER_TICK_MINUTES * 60 * 1000);
}
