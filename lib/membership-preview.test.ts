import { describe, expect, it } from "vitest";

import {
  invoiceTotalWithTaxCents,
  resolveEnrollPreviewMode,
} from "@/lib/membership-preview";

describe("resolveEnrollPreviewMode", () => {
  it("branches recurring plans first so invalid or blank dates never show one-off copy", () => {
    expect(resolveEnrollPreviewMode("RECURRING", "")).toBe("invalid-date");
    expect(resolveEnrollPreviewMode("RECURRING", "2026-02-31")).toBe(
      "invalid-date",
    );
    expect(resolveEnrollPreviewMode("RECURRING", "2026-12-27")).toBe(
      "recurring",
    );
    expect(resolveEnrollPreviewMode("ITEM", "")).toBe("one-off");
    expect(resolveEnrollPreviewMode("ITEM", "2026-12-27")).toBe("one-off");
  });
});

describe("invoiceTotalWithTaxCents", () => {
  it("adds rounded tax to the plan price for the first invoice preview", () => {
    expect(invoiceTotalWithTaxCents(10000, 0)).toBe(10000);
    expect(invoiceTotalWithTaxCents(10000, 10)).toBe(11000);
    expect(invoiceTotalWithTaxCents(9999, 8.25)).toBe(10824);
  });
});
