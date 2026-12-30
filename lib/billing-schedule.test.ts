import { describe, expect, it } from "vitest";

import {
  addBillingDays,
  advanceBillingCycle,
  billingDueDateIso,
  parseCalendarDateUtc,
} from "@/lib/billing-schedule";

describe("billing-schedule", () => {
  it("adds days in UTC and advances calendar months with clamping", () => {
    const start = parseCalendarDateUtc("2026-12-27");
    expect(start).not.toBeNull();
    expect(addBillingDays(start!, 14).toISOString().slice(0, 10)).toBe(
      "2027-01-10",
    );
    expect(
      advanceBillingCycle(start!, "MONTHLY").toISOString().slice(0, 10),
    ).toBe("2027-01-27");
    expect(
      advanceBillingCycle(parseCalendarDateUtc("2026-01-31")!, "MONTHLY")
        .toISOString()
        .slice(0, 10),
    ).toBe("2026-02-28");
  });

  it("restores the original anchor day after an end-of-month clamp", () => {
    const jan31 = parseCalendarDateUtc("2026-01-31")!;
    const feb28 = advanceBillingCycle(jan31, "MONTHLY", 31);
    expect(feb28.toISOString().slice(0, 10)).toBe("2026-02-28");
    const mar31 = advanceBillingCycle(feb28, "MONTHLY", 31);
    expect(mar31.toISOString().slice(0, 10)).toBe("2026-03-31");
    const apr30 = advanceBillingCycle(mar31, "MONTHLY", 31);
    expect(apr30.toISOString().slice(0, 10)).toBe("2026-04-30");
    const may31 = advanceBillingCycle(apr30, "MONTHLY", 31);
    expect(may31.toISOString().slice(0, 10)).toBe("2026-05-31");
  });

  it("keeps quarterly and yearly anchors across shorter months and leap years", () => {
    const jan31 = parseCalendarDateUtc("2026-01-31")!;
    const apr30 = advanceBillingCycle(jan31, "QUARTERLY", 31);
    expect(apr30.toISOString().slice(0, 10)).toBe("2026-04-30");
    expect(
      advanceBillingCycle(apr30, "QUARTERLY", 31).toISOString().slice(0, 10),
    ).toBe("2026-07-31");

    const leapDay = parseCalendarDateUtc("2024-02-29")!;
    const nextYear = advanceBillingCycle(leapDay, "YEARLY", 29);
    expect(nextYear.toISOString().slice(0, 10)).toBe("2025-02-28");
    const nextLeap = advanceBillingCycle(
      advanceBillingCycle(
        advanceBillingCycle(nextYear, "YEARLY", 29),
        "YEARLY",
        29,
      ),
      "YEARLY",
      29,
    );
    expect(nextLeap.toISOString().slice(0, 10)).toBe("2028-02-29");
  });

  it("rejects malformed and rolled-over dates", () => {
    expect(parseCalendarDateUtc("2026-02-31")).toBeNull();
    expect(parseCalendarDateUtc("27/12/2026")).toBeNull();
    expect(parseCalendarDateUtc("")).toBeNull();
  });

  it("derives an ISO due date from the issue date and due-days term", () => {
    expect(billingDueDateIso("2026-12-27", 14)).toBe("2027-01-10");
    expect(billingDueDateIso("2026-02-31", 14)).toBeNull();
    expect(billingDueDateIso("", 14)).toBeNull();
  });
});
