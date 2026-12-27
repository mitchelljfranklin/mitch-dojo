import { describe, expect, it } from "vitest";

import {
  addWeeks,
  findTrainerConflictIds,
  getWeekDays,
  parseWeekStart,
  startOfWeekMonday,
  timesOverlap,
} from "@/lib/schedule-week";

describe("schedule week helpers", () => {
  it("starts weeks on Monday", () => {
    // 2026-12-27 is a Sunday; the Monday of that week is 2026-12-21.
    expect(
      startOfWeekMonday(new Date(2026, 11, 27))
        .toISOString()
        .slice(0, 10),
    ).toBe("2026-12-21");
    expect(
      startOfWeekMonday(new Date(2026, 11, 23))
        .toISOString()
        .slice(0, 10),
    ).toBe("2026-12-21");
  });

  it("parses valid week anchors and falls back for invalid input", () => {
    expect(
      parseWeekStart("2026-12-23", new Date(2027, 0, 1))
        .toISOString()
        .slice(0, 10),
    ).toBe("2026-12-21");
    const fallback = parseWeekStart("not-a-date", new Date(2026, 11, 27));
    expect(fallback.toISOString().slice(0, 10)).toBe("2026-12-21");
  });

  it("builds seven days and navigates by weeks", () => {
    const weekStart = parseWeekStart("2026-12-21");
    const days = getWeekDays(weekStart);
    expect(days.map((day) => day.isoDate)).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
    expect(addWeeks(weekStart, 1).toISOString().slice(0, 10)).toBe(
      "2026-12-28",
    );
  });

  it("detects overlapping times and trainer conflicts only for the same trainer", () => {
    expect(timesOverlap("18:00", "19:00", "18:30", "19:30")).toBe(true);
    expect(timesOverlap("18:00", "19:00", "19:00", "20:00")).toBe(false);

    const conflicts = findTrainerConflictIds([
      {
        id: "a",
        weekday: 1,
        startTime: "18:00",
        endTime: "19:00",
        trainerId: "trainer-1",
      },
      {
        id: "b",
        weekday: 1,
        startTime: "18:30",
        endTime: "19:30",
        trainerId: "trainer-1",
      },
      {
        id: "c",
        weekday: 1,
        startTime: "18:00",
        endTime: "19:00",
        trainerId: "trainer-2",
      },
    ]);
    expect([...conflicts].sort()).toEqual(["a", "b"]);
  });
});
