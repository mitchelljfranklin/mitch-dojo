import { describe, expect, it } from "vitest";

import {
  DEFAULT_ANALYTICS_RANGE,
  getAnalyticsRange,
  parseAnalyticsRange,
  previousAnalyticsPeriodNow,
} from "@/lib/analytics-range";

describe("analytics range", () => {
  it("falls back to the default preset for missing or invalid values", () => {
    expect(parseAnalyticsRange(undefined)).toBe(DEFAULT_ANALYTICS_RANGE);
    expect(parseAnalyticsRange("bogus")).toBe(DEFAULT_ANALYTICS_RANGE);
    expect(parseAnalyticsRange("30")).toBe(DEFAULT_ANALYTICS_RANGE);
  });

  it("accepts each supported preset", () => {
    expect(parseAnalyticsRange("30d")).toBe("30d");
    expect(parseAnalyticsRange("90d")).toBe("90d");
    expect(parseAnalyticsRange("12m")).toBe("12m");
  });

  it("maps presets to day/week/month windows", () => {
    expect(getAnalyticsRange("30d")).toMatchObject({
      days: 30,
      attendanceWeeks: 5,
      revenueMonths: 1,
    });
    expect(getAnalyticsRange("90d")).toMatchObject({
      days: 90,
      attendanceWeeks: 13,
      revenueMonths: 3,
    });
    expect(getAnalyticsRange("12m")).toMatchObject({
      days: 365,
      attendanceWeeks: 53,
      revenueMonths: 12,
    });
  });

  it("places the previous period immediately before the current window", () => {
    const now = new Date(2026, 11, 30, 15, 0);
    const previousNow = previousAnalyticsPeriodNow(now, 30);
    expect(previousNow.getDate()).toBe(30);
    expect(previousNow.getMonth()).toBe(10);
    expect(previousNow.getHours()).toBe(12);
    // Current window: [now - 29, now]; previous: [now - 59, now - 30],
    // contiguous with no gap or overlap.
    expect(previousNow.getDate()).toBeLessThanOrEqual(now.getDate());
  });
});
