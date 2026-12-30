import type { BillingPeriod } from "@/lib/schemas/membership";

// Pure UTC calendar-date arithmetic shared by server billing and client
// previews (conversion/enrollment sheets) so both show the same dates.
export function addBillingDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function advanceBillingCycle(
  date: Date,
  period: BillingPeriod,
  anchorDay?: number | null,
): Date {
  const next = new Date(date);
  const explicitAnchor =
    anchorDay !== undefined && anchorDay !== null && Number.isFinite(anchorDay)
      ? Math.min(Math.max(Math.trunc(anchorDay), 1), 31)
      : null;
  switch (period) {
    case "WEEKLY":
      return addBillingDays(next, 7);
    case "MONTHLY":
    case "QUARTERLY": {
      const months = period === "MONTHLY" ? 1 : 3;
      const originalDay = explicitAnchor ?? next.getUTCDate();
      next.setUTCDate(1);
      next.setUTCMonth(next.getUTCMonth() + months);
      const daysInTargetMonth = new Date(
        Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
      ).getUTCDate();
      next.setUTCDate(Math.min(originalDay, daysInTargetMonth));
      return next;
    }
    case "YEARLY": {
      const originalDay = explicitAnchor ?? next.getUTCDate();
      next.setUTCDate(1);
      next.setUTCFullYear(next.getUTCFullYear() + 1);
      const daysInTargetMonth = new Date(
        Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
      ).getUTCDate();
      next.setUTCDate(Math.min(originalDay, daysInTargetMonth));
      return next;
    }
    default:
      return next;
  }
}

// Parses an ISO calendar date input (YYYY-MM-DD) as UTC midnight. Returns
// null for malformed or rolled-over dates.
export function parseCalendarDateUtc(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.toISOString().slice(0, 10) !== value) return null;
  return parsed;
}

export function billingDueDateIso(
  issueDateIso: string,
  dueDays: number,
): string | null {
  const parsed = parseCalendarDateUtc(issueDateIso);
  if (!parsed) return null;
  return addBillingDays(parsed, dueDays).toISOString().slice(0, 10);
}
