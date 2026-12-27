import { describe, expect, it } from "vitest";

import {
  calendarDateUtcStart,
  localCalendarDateIso,
  todayCalendarDateUtc,
} from "./calendar-date";

describe("calendar date helpers", () => {
  it("formats local calendar dates with day offsets across month boundaries", () => {
    const base = new Date(2026, 11, 31, 23, 30);
    expect(localCalendarDateIso(base)).toBe("2026-12-31");
    expect(localCalendarDateIso(base, 1)).toBe("2027-01-01");
    expect(localCalendarDateIso(base, -31)).toBe("2026-11-30");
  });

  it("creates UTC midnight from an ISO calendar date", () => {
    const date = calendarDateUtcStart("2026-12-27");
    expect(date.toISOString()).toBe("2026-12-27T00:00:00.000Z");
  });

  it("returns today's calendar date at UTC midnight", () => {
    const today = todayCalendarDateUtc();
    expect(today.toISOString().slice(0, 10)).toBe(localCalendarDateIso());
    expect(today.toISOString().slice(11)).toBe("00:00:00.000Z");
  });
});
