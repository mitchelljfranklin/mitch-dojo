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
