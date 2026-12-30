import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@/lib/permissions";

import {
  getStudentDetailAccess,
  resolveStudentDetailTab,
} from "./student-detail-access";

describe("getStudentDetailAccess", () => {
  it("denies attendance, belt, and attendance-rate access to students:view-only roles", () => {
    const access = getStudentDetailAccess([PERMISSIONS.STUDENTS_VIEW]);
    expect(access).toEqual({
      canViewAttendance: false,
      canViewBelts: false,
      canViewAttendanceRate: false,
    });
  });

  it("grants attendance independently of belts and requires analytics for the rate", () => {
    const attendance = getStudentDetailAccess([
      PERMISSIONS.STUDENTS_VIEW,
      PERMISSIONS.ATTENDANCE_VIEW,
    ]);
    expect(attendance.canViewAttendance).toBe(true);
    expect(attendance.canViewBelts).toBe(false);
    expect(attendance.canViewAttendanceRate).toBe(false);

    const analyticsOnly = getStudentDetailAccess([
      PERMISSIONS.STUDENTS_VIEW,
      PERMISSIONS.ANALYTICS_VIEW,
    ]);
    expect(analyticsOnly.canViewAttendance).toBe(false);
    expect(analyticsOnly.canViewAttendanceRate).toBe(false);

    const withAnalytics = getStudentDetailAccess([
      PERMISSIONS.STUDENTS_VIEW,
      PERMISSIONS.ATTENDANCE_VIEW,
      PERMISSIONS.ANALYTICS_VIEW,
    ]);
    expect(withAnalytics.canViewAttendanceRate).toBe(true);
  });

  it("grants belts independently of attendance", () => {
    const access = getStudentDetailAccess([
      PERMISSIONS.STUDENTS_VIEW,
      PERMISSIONS.BELTS_VIEW,
    ]);
    expect(access.canViewBelts).toBe(true);
    expect(access.canViewAttendance).toBe(false);
  });
});

describe("resolveStudentDetailTab", () => {
  it("falls back to overview for unpermitted attendance and belt tabs", () => {
    const access = { canViewAttendance: false, canViewBelts: false };
    expect(resolveStudentDetailTab("attendance", access)).toBe("overview");
    expect(resolveStudentDetailTab("belts", access)).toBe("overview");
    expect(resolveStudentDetailTab("notes", access)).toBe("notes");
    expect(resolveStudentDetailTab("agreements", access)).toBe("agreements");
  });

  it("allows permitted attendance and belt tabs", () => {
    const access = { canViewAttendance: true, canViewBelts: true };
    expect(resolveStudentDetailTab("attendance", access)).toBe("attendance");
    expect(resolveStudentDetailTab("belts", access)).toBe("belts");
  });

  it("enforces attendance and belt tabs independently", () => {
    const attendanceOnly = { canViewAttendance: true, canViewBelts: false };
    expect(resolveStudentDetailTab("attendance", attendanceOnly)).toBe(
      "attendance",
    );
    expect(resolveStudentDetailTab("belts", attendanceOnly)).toBe("overview");

    const beltsOnly = { canViewAttendance: false, canViewBelts: true };
    expect(resolveStudentDetailTab("attendance", beltsOnly)).toBe("overview");
    expect(resolveStudentDetailTab("belts", beltsOnly)).toBe("belts");
  });
});
