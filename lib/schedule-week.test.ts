import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { calendarDateUtcStart } from "@/lib/calendar-date";
import {
  addWeeks,
  cancelledSessionKey,
  findTrainerConflictIds,
  getWeekDays,
  parseWeekStart,
  startOfWeekMonday,
  timesOverlap,
  weekIso,
} from "@/lib/schedule-week";

const ORIGINAL_TIME_ZONE = process.env.TZ;

beforeEach(() => {
  process.env.TZ = "America/New_York";
});

afterAll(() => {
  if (ORIGINAL_TIME_ZONE === undefined) {
    delete process.env.TZ;
  } else {
    process.env.TZ = ORIGINAL_TIME_ZONE;
  }
});

describe("schedule week helpers", () => {
  it("starts weeks on Monday across the UTC calendar date", () => {
    // 2026-12-27 is a Sunday; the Monday of that week is 2026-12-21.
    expect(weekIso(startOfWeekMonday(calendarDateUtcStart("2026-12-27")))).toBe(
      "2026-12-21",
    );
    expect(weekIso(startOfWeekMonday(calendarDateUtcStart("2026-12-23")))).toBe(
      "2026-12-21",
    );
    expect(weekIso(startOfWeekMonday(calendarDateUtcStart("2026-12-21")))).toBe(
      "2026-12-21",
    );
  });

  it("parses valid week anchors as UTC Mondays and falls back for invalid input", () => {
    const anchor = parseWeekStart("2026-12-23", new Date(2027, 0, 1));
    expect(weekIso(anchor)).toBe("2026-12-21");
    expect(anchor.toISOString()).toBe("2026-12-21T00:00:00.000Z");

    // Sunday 23:30 local is already Monday in UTC; the fallback must still
    // resolve to the local calendar week.
    const fallback = parseWeekStart(
      "not-a-date",
      new Date(2026, 11, 27, 23, 30),
    );
    expect(weekIso(fallback)).toBe("2026-12-21");

    const missing = parseWeekStart(undefined, new Date(2026, 11, 27, 23, 30));
    expect(weekIso(missing)).toBe("2026-12-21");
  });

  it("builds seven days and navigates by weeks without shifting dates", () => {
    const weekStart = parseWeekStart("2026-12-21");
    expect(weekIso(weekStart)).toBe("2026-12-21");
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
    expect(weekIso(addWeeks(weekStart, 1))).toBe("2026-12-28");
    expect(weekIso(addWeeks(weekStart, -1))).toBe("2026-12-14");
  });

  it("maps cancelled sessions by UTC date key", () => {
    const sessionDate = calendarDateUtcStart("2026-12-22");
    const day = getWeekDays(parseWeekStart("2026-12-21")).find(
      (entry) => entry.isoDate === "2026-12-22",
    );
    expect(day).toBeDefined();
    expect(cancelledSessionKey("course-1", sessionDate, "18:00")).toBe(
      "course-1|2026-12-22|18:00",
    );
    expect(cancelledSessionKey("course-1", day!.date, "18:00")).toBe(
      "course-1|2026-12-22|18:00",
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
