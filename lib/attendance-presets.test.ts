import { describe, expect, it } from "vitest";

import {
  getAttendancePresetRange,
  parseAttendancePreset,
} from "@/lib/attendance-presets";

describe("attendance date presets", () => {
  const now = new Date(2026, 11, 27); // Sunday 27 Dec 2026

  it("parses valid presets and ignores invalid values", () => {
    expect(parseAttendancePreset("today")).toBe("today");
    expect(parseAttendancePreset("thisWeek")).toBe("thisWeek");
    expect(parseAttendancePreset("last4weeks")).toBe("last4weeks");
    expect(parseAttendancePreset("next7days")).toBe("next7days");
    expect(parseAttendancePreset("bogus")).toBeUndefined();
    expect(parseAttendancePreset(undefined)).toBeUndefined();
  });

  it("computes ranges for each preset", () => {
    expect(getAttendancePresetRange("today", now)).toEqual({
      from: "2026-12-27",
      to: "2026-12-27",
    });
    expect(getAttendancePresetRange("thisWeek", now)).toEqual({
      from: "2026-12-21",
      to: "2026-12-27",
    });
    expect(getAttendancePresetRange("last4weeks", now)).toEqual({
      from: "2026-11-30",
      to: "2026-12-27",
    });
    expect(getAttendancePresetRange("next7days", now)).toEqual({
      from: "2026-12-27",
      to: "2027-01-03",
    });
  });
});
