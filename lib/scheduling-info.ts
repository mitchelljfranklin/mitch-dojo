export const SCHEDULER_TICK_MINUTES = 5;

export function parseValidDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function computeNextSchedulerRun(
  lastRunIso: string | null,
  internalSchedulerEnabled: boolean,
): Date | null {
  if (!internalSchedulerEnabled) return null;
  const lastRun = parseValidDate(lastRunIso);
  if (!lastRun) return null;
  return new Date(lastRun.getTime() + SCHEDULER_TICK_MINUTES * 60 * 1000);
}
