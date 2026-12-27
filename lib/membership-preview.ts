import { parseCalendarDateUtc } from "@/lib/billing-schedule";

export type EnrollPreviewMode = "recurring" | "one-off" | "invalid-date";

// Recurring is checked before the start-date validation branch so an empty or
// invalid date never falls through to the one-off copy.
export function resolveEnrollPreviewMode(
  planType: string,
  startDateIso: string,
): EnrollPreviewMode {
  if (planType !== "RECURRING") return "one-off";
  return parseCalendarDateUtc(startDateIso) ? "recurring" : "invalid-date";
}

export function invoiceTotalWithTaxCents(
  priceCents: number,
  taxRatePercent: number,
): number {
  return priceCents + Math.round(priceCents * (taxRatePercent / 100));
}
