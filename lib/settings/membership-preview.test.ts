import { describe, expect, it } from "vitest";

import {
  computeSampleInvoicePreview,
  formatMoney,
  getMembershipConsequences,
  normalizeCurrencyCode,
  SAMPLE_PLAN_PRICE_CENTS,
} from "./membership-preview";

describe("computeSampleInvoicePreview", () => {
  const issuedOn = new Date("2026-12-27T00:00:00.000Z");

  it("computes due date, tax and total from settings", () => {
    const preview = computeSampleInvoicePreview(
      {
        currency: "usd",
        invoiceDueDays: 14,
        taxRatePercent: 10,
        taxLabel: "GST",
      },
      issuedOn,
    );

    expect(preview.currency).toBe("USD");
    expect(preview.subtotalCents).toBe(SAMPLE_PLAN_PRICE_CENTS);
    expect(preview.taxCents).toBe(1800);
    expect(preview.totalCents).toBe(19800);
    expect(preview.taxLabel).toBe("GST");
    expect(preview.dueOn.toISOString().slice(0, 10)).toBe("2027-01-10");
  });

  it("handles zero tax and zero due days", () => {
    const preview = computeSampleInvoicePreview(
      { currency: "eur", invoiceDueDays: 0, taxRatePercent: 0, taxLabel: "" },
      issuedOn,
    );

    expect(preview.taxCents).toBe(0);
    expect(preview.totalCents).toBe(SAMPLE_PLAN_PRICE_CENTS);
    expect(preview.dueOn.toISOString()).toBe(issuedOn.toISOString());
    expect(preview.taxLabel).toBe("Tax");
  });

  it("clamps invalid tax rates and currency codes", () => {
    const preview = computeSampleInvoicePreview(
      {
        currency: "xx",
        invoiceDueDays: 5,
        taxRatePercent: -4,
        taxLabel: "VAT",
      },
      issuedOn,
    );

    expect(preview.currency).toBe("USD");
    expect(preview.taxCents).toBe(0);
  });

  it("rounds tax to the nearest cent", () => {
    const preview = computeSampleInvoicePreview(
      {
        currency: "USD",
        invoiceDueDays: 7,
        taxRatePercent: 7.5,
        taxLabel: "Tax",
      },
      issuedOn,
    );

    expect(preview.taxCents).toBe(1350);
    expect(preview.totalCents).toBe(19350);
  });
});

describe("normalizeCurrencyCode and formatMoney", () => {
  it("normalizes valid codes and formats money", () => {
    expect(normalizeCurrencyCode(" gbp ")).toBe("GBP");
    expect(normalizeCurrencyCode("")).toBe("USD");
    expect(formatMoney(19800, "USD", "en-US")).toContain("198.00");
  });
});

describe("getMembershipConsequences", () => {
  const saved = { autoGenerateInvoices: true, suspendAfterOverdueDays: 30 };

  it("returns nothing when values match", () => {
    expect(getMembershipConsequences(saved, saved)).toEqual([]);
  });

  it("flags turning auto-generation off", () => {
    expect(
      getMembershipConsequences(
        { ...saved, autoGenerateInvoices: false },
        saved,
      ),
    ).toEqual([{ kind: "autoGenerationOff" }]);
  });

  it("flags lowering and disabling suspension days", () => {
    expect(
      getMembershipConsequences(
        { ...saved, suspendAfterOverdueDays: 10 },
        saved,
      ),
    ).toEqual([{ kind: "suspensionLowered", from: 30, to: 10 }]);
    expect(
      getMembershipConsequences(
        { ...saved, suspendAfterOverdueDays: 0 },
        saved,
      ),
    ).toEqual([{ kind: "suspensionDisabled" }]);
  });

  it("does not flag raising suspension days", () => {
    expect(
      getMembershipConsequences(
        { ...saved, suspendAfterOverdueDays: 45 },
        saved,
      ),
    ).toEqual([]);
  });
});
