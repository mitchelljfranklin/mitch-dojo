import { localCalendarDateUtcStart } from "@/lib/calendar-date";

export type MembershipPreviewInput = {
  currency: string;
  invoiceDueDays: number;
  taxRatePercent: number;
  taxLabel: string;
  autoGenerateInvoices: boolean;
  suspendAfterOverdueDays: number;
};

export type SampleInvoicePreview = {
  currency: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  taxLabel: string;
  issuedOn: Date;
  dueOn: Date;
};

export const SAMPLE_PLAN_PRICE_CENTS = 18000;
export const MAX_INVOICE_DUE_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export function normalizeCurrencyCode(value: string): string {
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : "USD";
}

export function clampInvoiceDueDays(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(Math.trunc(value), 0), MAX_INVOICE_DUE_DAYS);
}

// Calendar dates are represented at UTC midnight so adding whole days and
// formatting with timeZone: "UTC" can never drift a day across time zones.
// The calendar day itself is the deployment-local day (same helper billing
// uses), so the preview matches invoices generated in non-UTC timezones.
export function startOfUtcDay(date: Date): Date {
  return localCalendarDateUtcStart(date);
}

export function computeSampleInvoicePreview(
  input: Pick<
    MembershipPreviewInput,
    "currency" | "invoiceDueDays" | "taxRatePercent" | "taxLabel"
  >,
  issuedOn: Date = new Date(),
): SampleInvoicePreview {
  const subtotalCents = SAMPLE_PLAN_PRICE_CENTS;
  const taxRate = Number.isFinite(input.taxRatePercent)
    ? Math.min(Math.max(input.taxRatePercent, 0), 100)
    : 0;
  const taxCents = Math.round((subtotalCents * taxRate) / 100);
  const dueDays = clampInvoiceDueDays(input.invoiceDueDays);
  const issuedDate = startOfUtcDay(issuedOn);
  const dueOn = new Date(issuedDate.getTime() + dueDays * DAY_MS);
  const currency = normalizeCurrencyCode(input.currency);

  return {
    currency,
    subtotalCents,
    taxCents,
    totalCents: subtotalCents + taxCents,
    taxLabel: input.taxLabel.trim(),
    issuedOn: issuedDate,
    dueOn,
  };
}

export function formatMoney(
  cents: number,
  currency: string,
  locale: string,
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: normalizeCurrencyCode(currency),
    }).format(cents / 100);
  } catch {
    return `${normalizeCurrencyCode(currency)} ${(cents / 100).toFixed(2)}`;
  }
}

export type MembershipConsequence =
  | { kind: "autoGenerationOff" }
  | { kind: "suspensionDisabled" }
  | { kind: "suspensionLowered"; from: number; to: number };

export function getMembershipConsequences(
  current: Pick<
    MembershipPreviewInput,
    "autoGenerateInvoices" | "suspendAfterOverdueDays"
  >,
  saved: Pick<
    MembershipPreviewInput,
    "autoGenerateInvoices" | "suspendAfterOverdueDays"
  >,
): MembershipConsequence[] {
  const consequences: MembershipConsequence[] = [];

  if (saved.autoGenerateInvoices && !current.autoGenerateInvoices) {
    consequences.push({ kind: "autoGenerationOff" });
  }

  if (current.suspendAfterOverdueDays < saved.suspendAfterOverdueDays) {
    if (current.suspendAfterOverdueDays === 0) {
      consequences.push({ kind: "suspensionDisabled" });
    } else {
      consequences.push({
        kind: "suspensionLowered",
        from: saved.suspendAfterOverdueDays,
        to: current.suspendAfterOverdueDays,
      });
    }
  }

  return consequences;
}
