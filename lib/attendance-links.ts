import type { AttendancePresetKey } from "@/lib/attendance-presets";
import { isValidIsoDateString } from "@/lib/utils";

export type AttendanceFilterLinkState = {
  location: string;
  courseName: string;
  courseId: string | undefined;
  status: string;
  presetKey: AttendancePresetKey | undefined;
  fromParam: string;
  toParam: string;
  needsMarking: boolean;
};

export type AttendanceFilterLinks = {
  clearCourseScopeHref: string;
  presetHref: (key: AttendancePresetKey) => string;
  needsMarkingHref: string;
};

function baseFilterParams(filters: AttendanceFilterLinkState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.location) params.set("location", filters.location);
  if (filters.courseName) params.set("course", filters.courseName);
  if (filters.courseId) params.set("courseId", filters.courseId);
  if (filters.status) params.set("status", filters.status);
  return params;
}

function appendDateFilterParams(
  params: URLSearchParams,
  filters: AttendanceFilterLinkState,
): void {
  if (filters.presetKey) {
    params.set("preset", filters.presetKey);
    return;
  }
  if (isValidIsoDateString(filters.fromParam)) {
    params.set("from", filters.fromParam);
  }
  if (isValidIsoDateString(filters.toParam)) {
    params.set("to", filters.toParam);
  }
}

function attendanceHref(params: URLSearchParams): string {
  const search = params.toString();
  return search ? `/attendance?${search}` : "/attendance";
}

export function buildAttendanceFilterLinks(
  filters: AttendanceFilterLinkState,
): AttendanceFilterLinks {
  const clearCourseScopeParams = baseFilterParams(filters);
  clearCourseScopeParams.delete("courseId");
  clearCourseScopeParams.delete("course");
  appendDateFilterParams(clearCourseScopeParams, filters);
  if (filters.needsMarking) clearCourseScopeParams.set("needsMarking", "1");

  const needsMarkingParams = baseFilterParams(filters);
  appendDateFilterParams(needsMarkingParams, filters);
  if (!filters.needsMarking) needsMarkingParams.set("needsMarking", "1");

  return {
    clearCourseScopeHref: attendanceHref(clearCourseScopeParams),
    needsMarkingHref: attendanceHref(needsMarkingParams),
    presetHref: (key) => {
      const params = baseFilterParams(filters);
      params.set("preset", key);
      if (filters.needsMarking) params.set("needsMarking", "1");
      return attendanceHref(params);
    },
  };
}
