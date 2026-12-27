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

export function normalizeCurrencyCode(value: string): string {
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : "USD";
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
  const dueDays = Number.isFinite(input.invoiceDueDays)
    ? Math.max(0, Math.trunc(input.invoiceDueDays))
    : 0;
  const dueOn = new Date(issuedOn.getTime() + dueDays * 24 * 60 * 60 * 1000);
  const currency = normalizeCurrencyCode(input.currency);

  return {
    currency,
    subtotalCents,
    taxCents,
    totalCents: subtotalCents + taxCents,
    taxLabel: input.taxLabel.trim() || "Tax",
    issuedOn,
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
