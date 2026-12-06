import { describe, expect, it } from "vitest";

import { groupSlotsByWeekday } from "./schedule";

describe("groupSlotsByWeekday", () => {
  it("orders days Monday first and skips empty days", () => {
    const groups = groupSlotsByWeekday([
      { weekday: 0, startTime: "10:00" },
      { weekday: 3, startTime: "18:00" },
      { weekday: 1, startTime: "06:30" },
    ]);

    expect(groups.map((group) => group.weekday)).toEqual([1, 3, 0]);
  });

  it("sorts each day by start time", () => {
    const groups = groupSlotsByWeekday([
      { weekday: 2, startTime: "19:00" },
      { weekday: 2, startTime: "07:00" },
      { weekday: 2, startTime: "12:30" },
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.slots.map((slot) => slot.startTime)).toEqual([
      "07:00",
      "12:30",
      "19:00",
    ]);
  });

  it("keeps the slot payload intact", () => {
    const slot = {
      weekday: 5,
      startTime: "17:00",
      endTime: "18:00",
      courseName: "Kids Karate",
    };
    const groups = groupSlotsByWeekday([slot]);

    expect(groups[0]?.slots[0]).toBe(slot);
  });

  it("returns no groups for an empty timetable", () => {
    expect(groupSlotsByWeekday([])).toEqual([]);
  });
});
