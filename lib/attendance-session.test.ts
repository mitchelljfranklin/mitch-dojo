import { describe, expect, it } from "vitest";

import { statusMapFor, summarizeAttendance } from "./attendance-session";

describe("summarizeAttendance", () => {
  it("treats an all-unmarked roster as unscored", () => {
    const summary = summarizeAttendance([null, null]);
    expect(summary.marked).toBe(0);
    expect(summary.unmarked).toBe(2);
    expect(summary.trained).toBe(0);
    expect(summary.percent).toBeNull();
    expect(summary.counts).toEqual({
      PRESENT: 0,
      LATE: 0,
      EXCUSED: 0,
      ABSENT: 0,
    });
  });

  it("counts marked statuses and computes trained percentage over the roster", () => {
    const summary = summarizeAttendance(["PRESENT", "LATE", "ABSENT", null]);
    expect(summary.marked).toBe(3);
    expect(summary.unmarked).toBe(1);
    expect(summary.trained).toBe(2);
    expect(summary.total).toBe(4);
    expect(summary.percent).toBe(50);
    expect(summary.counts).toEqual({
      PRESENT: 1,
      LATE: 1,
      EXCUSED: 0,
      ABSENT: 1,
    });
  });

  it("marks all statuses for the mark-all-present action", () => {
    expect(
      statusMapFor(
        [
          { studentId: "a", status: null },
          { studentId: "b", status: "ABSENT" },
        ],
        "PRESENT",
      ),
    ).toEqual({ a: "PRESENT", b: "PRESENT" });
  });
});
