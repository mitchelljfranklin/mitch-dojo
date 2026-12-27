import { describe, expect, it } from "vitest";

import { localMidnight, localMonthStart } from "./calendar-date";

function withTimezone(timezone: string, run: () => void) {
  const previous = process.env.TZ;
  process.env.TZ = timezone;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

describe("local calendar boundaries", () => {
  it("returns local-midnight instants for month and day boundaries", () => {
    withTimezone("Asia/Tokyo", () => {
      const now = new Date(2026, 11, 27, 23, 0);
      const monthStart = localMonthStart(now);
      expect(monthStart.getTime()).toBe(new Date(2026, 11, 1, 0, 0).getTime());
      expect(monthStart.toISOString()).toBe("2026-11-30T15:00:00.000Z");

      const midnight = localMidnight(now, -14);
      expect(midnight.getHours()).toBe(0);
      expect(midnight.getDate()).toBe(13);
    });

    withTimezone("America/New_York", () => {
      const now = new Date(2026, 11, 27, 23, 0);
      const monthStart = localMonthStart(now);
      expect(monthStart.getTime()).toBe(new Date(2026, 11, 1, 0, 0).getTime());
      expect(monthStart.toISOString()).toBe("2026-12-01T05:00:00.000Z");
    });
  });
});
