import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  getAttendancePresetRange,
  parseAttendancePreset,
} from "@/lib/attendance-presets";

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

describe("attendance date presets", () => {
  it("parses valid presets and ignores invalid values", () => {
    expect(parseAttendancePreset("today")).toBe("today");
    expect(parseAttendancePreset("thisWeek")).toBe("thisWeek");
    expect(parseAttendancePreset("last4weeks")).toBe("last4weeks");
    expect(parseAttendancePreset("next7days")).toBe("next7days");
    expect(parseAttendancePreset("bogus")).toBeUndefined();
    expect(parseAttendancePreset(undefined)).toBeUndefined();
  });

  it("computes ranges for each preset", () => {
    // Sunday 27 Dec 2026, 23:30 local (already Monday in UTC).
    const now = new Date(2026, 11, 27, 23, 30);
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
      to: "2027-01-02",
    });
  });

  it("builds this week from the UTC Monday of the local calendar date", () => {
    // Wednesday 30 Dec 2026 local.
    const wednesday = new Date(2026, 11, 30, 1, 0);
    expect(getAttendancePresetRange("thisWeek", wednesday)).toEqual({
      from: "2026-12-28",
      to: "2027-01-03",
    });
  });
});
