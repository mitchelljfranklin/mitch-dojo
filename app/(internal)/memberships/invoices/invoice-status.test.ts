import { describe, expect, it } from "vitest";

import {
  invoicePaymentProgressPercent,
  invoiceStatusTintClass,
} from "./invoice-status";

describe("invoiceStatusTintClass", () => {
  it("uses the warning tint for open overdue invoices", () => {
    expect(invoiceStatusTintClass("OPEN", true)).toBe(
      "bg-warning/10 text-warning-text",
    );
  });

  it("ignores a stale overdue flag for paid and void invoices", () => {
    expect(invoiceStatusTintClass("PAID", true)).toBe(
      "bg-success/10 text-success-text",
    );
    expect(invoiceStatusTintClass("VOID", true)).toBe(
      "bg-muted text-muted-foreground",
    );
  });

  it("maps open, paid and void invoices to semantic tones", () => {
    expect(invoiceStatusTintClass("OPEN", false)).toBe(
      "bg-[var(--info)]/10 text-info-text",
    );
    expect(invoiceStatusTintClass("PAID", false)).toBe(
      "bg-success/10 text-success-text",
    );
    expect(invoiceStatusTintClass("VOID", false)).toBe(
      "bg-muted text-muted-foreground",
    );
  });
});

describe("invoicePaymentProgressPercent", () => {
  it("computes a clamped rounded payment percentage", () => {
    expect(invoicePaymentProgressPercent(18000, 5000)).toBe(28);
    expect(invoicePaymentProgressPercent(18000, 18000)).toBe(100);
    expect(invoicePaymentProgressPercent(18000, 0)).toBe(0);
    expect(invoicePaymentProgressPercent(0, 0)).toBe(0);
    expect(invoicePaymentProgressPercent(100, 250)).toBe(100);
  });
});
