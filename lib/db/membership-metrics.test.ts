import { describe, expect, it } from "vitest";

import {
  countOverdueDays,
  daysUntilDate,
  estimateMonthlyRecurringCents,
  normalizedMonthlyCents,
  utcDateOnly,
} from "./membership-metrics";

describe("normalizedMonthlyCents", () => {
  it("keeps monthly prices as-is", () => {
    expect(normalizedMonthlyCents(18000, "MONTHLY")).toBe(18000);
  });

  it("normalises weekly prices using 52 weeks / 12 months", () => {
    expect(normalizedMonthlyCents(3500, "WEEKLY")).toBe(15167);
  });

  it("normalises quarterly and yearly prices", () => {
    expect(normalizedMonthlyCents(30000, "QUARTERLY")).toBe(10000);
    expect(normalizedMonthlyCents(120000, "YEARLY")).toBe(10000);
  });

  it("returns zero when the billing period is missing", () => {
    expect(normalizedMonthlyCents(5000, null)).toBe(0);
    expect(normalizedMonthlyCents(5000, undefined)).toBe(0);
  });
});

describe("countOverdueDays", () => {
  it("counts whole days past the due date", () => {
    const today = new Date(Date.UTC(2026, 11, 27));
    expect(countOverdueDays(new Date(Date.UTC(2026, 11, 15)), today)).toBe(12);
    expect(countOverdueDays(today, today)).toBe(0);
    expect(countOverdueDays(new Date(Date.UTC(2026, 11, 28)), today)).toBe(0);
  });
});

describe("daysUntilDate", () => {
  it("counts calendar days from UTC midnights without local-time drift", () => {
    const today = new Date(Date.UTC(2026, 0, 1));
    const target = new Date(Date.UTC(2026, 0, 5));
    expect(utcDateOnly(target).toISOString()).toBe("2026-01-05T00:00:00.000Z");
    expect(daysUntilDate(target, today)).toBe(4);
  });

  it("ignores a stored time-of-day and clamps past dates to zero", () => {
    const today = new Date(Date.UTC(2026, 0, 10));
    expect(daysUntilDate(new Date(Date.UTC(2026, 0, 12, 18, 30)), today)).toBe(
      2,
    );
    expect(daysUntilDate(new Date(Date.UTC(2026, 0, 9)), today)).toBe(0);
  });
});

describe("estimateMonthlyRecurringCents", () => {
  it("sums normalized monthly values for active recurring enrollments", () => {
    expect(
      estimateMonthlyRecurringCents([
        { plan: { priceCents: 18000, billingPeriod: "MONTHLY" } },
        { plan: { priceCents: 18000, billingPeriod: "MONTHLY" } },
        { plan: { priceCents: 3500, billingPeriod: "WEEKLY" } },
        { plan: { priceCents: 9500, billingPeriod: "MONTHLY" } },
      ]),
    ).toBe(18000 * 2 + 15167 + 9500);
  });

  it("returns zero for no enrollments", () => {
    expect(estimateMonthlyRecurringCents([])).toBe(0);
  });
});
