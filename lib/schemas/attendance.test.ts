import { describe, expect, it } from "vitest";

import {
  attendanceBulkSchema,
  pastAttendanceSchema,
  sessionNotesSchema,
} from "@/lib/schemas/attendance";

describe("session notes schema", () => {
  it("trims notes and rejects overly long input", () => {
    expect(sessionNotesSchema.parse("  Focus on katas  ")).toBe(
      "Focus on katas",
    );
    expect(sessionNotesSchema.safeParse("a".repeat(1001)).success).toBe(false);
    expect(sessionNotesSchema.safeParse("a".repeat(1000)).success).toBe(true);
  });
});

describe("pastAttendanceSchema", () => {
  it("accepts a valid historical entry and defaults status to PRESENT", () => {
    const parsed = pastAttendanceSchema.safeParse({
      courseId: "course-1",
      date: "2026-12-27",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        courseId: "course-1",
        date: "2026-12-27",
        status: "PRESENT",
      });
    }
  });

  it("accepts every attendance status", () => {
    for (const status of ["PRESENT", "LATE", "EXCUSED", "ABSENT"]) {
      expect(
        pastAttendanceSchema.safeParse({
          courseId: "course-1",
          date: "2026-12-27",
          status,
        }).success,
      ).toBe(true);
    }
  });

  it("rejects a missing course, missing date, invalid date, and bogus status", () => {
    expect(
      pastAttendanceSchema.safeParse({
        courseId: "",
        date: "2026-12-27",
      }).success,
    ).toBe(false);
    expect(
      pastAttendanceSchema.safeParse({
        courseId: "course-1",
        date: "",
      }).success,
    ).toBe(false);
    expect(
      pastAttendanceSchema.safeParse({
        courseId: "course-1",
        date: "not-a-date",
      }).success,
    ).toBe(false);
    expect(
      pastAttendanceSchema.safeParse({
        courseId: "course-1",
        date: "2026-02-31",
      }).success,
    ).toBe(false);
    expect(
      pastAttendanceSchema.safeParse({
        courseId: "course-1",
        date: "2026-12-27",
        status: "MAYBE",
      }).success,
    ).toBe(false);
  });
});

describe("attendanceBulkSchema", () => {
  it("accepts valid entries and empty batches, and rejects invalid or oversized batches", () => {
    expect(
      attendanceBulkSchema.safeParse({
        entries: [{ studentId: "student-1", status: "PRESENT" }],
      }).success,
    ).toBe(true);
    expect(attendanceBulkSchema.safeParse({ entries: [] }).success).toBe(true);
    expect(
      attendanceBulkSchema.safeParse({
        entries: [
          { studentId: "student-1", status: "PRESENT" },
          { studentId: "student-2", status: "UNKNOWN" },
        ],
      }).success,
    ).toBe(false);
    expect(
      attendanceBulkSchema.safeParse({
        entries: Array.from({ length: 201 }, (_, index) => ({
          studentId: `student-${index}`,
          status: "PRESENT",
        })),
      }).success,
    ).toBe(false);
  });
});
