import { describe, expect, it } from "vitest";

import {
  breakAppliesToLocation,
  filterUpcomingCalendarBreaks,
  isUpcomingCalendarBreak,
  utcMidnightFromLocalDate,
} from "./calendar-breaks";

describe("calendar break helpers", () => {
  const now = new Date(2026, 11, 27, 15, 30);

  it("treats a break ending today or later as upcoming", () => {
    const today = new Date(utcMidnightFromLocalDate(now));
    expect(isUpcomingCalendarBreak({ endDate: today }, now)).toBe(true);
    expect(
      isUpcomingCalendarBreak(
        { endDate: new Date(Date.UTC(2026, 11, 26)) },
        now,
      ),
    ).toBe(false);
  });

  it("filters and preserves the original order", () => {
    const entries = [
      { id: "past", endDate: new Date(Date.UTC(2026, 11, 20)) },
      { id: "upcoming", endDate: new Date(Date.UTC(2026, 11, 27)) },
      { id: "later", endDate: new Date(Date.UTC(2027, 0, 5)) },
    ];
    expect(filterUpcomingCalendarBreaks(entries, now).map((e) => e.id)).toEqual(
      ["upcoming", "later"],
    );
  });

  it("matches school-wide and location-specific breaks", () => {
    expect(breakAppliesToLocation({ locationId: null }, "loc-1")).toBe(true);
    expect(breakAppliesToLocation({ locationId: "loc-1" }, "loc-1")).toBe(true);
    expect(breakAppliesToLocation({ locationId: "loc-2" }, "loc-1")).toBe(
      false,
    );
  });
});
