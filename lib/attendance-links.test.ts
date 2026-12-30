import { describe, expect, it } from "vitest";

import {
  buildAttendanceFilterLinks,
  type AttendanceFilterLinkState,
} from "@/lib/attendance-links";

function paramsOf(href: string): URLSearchParams {
  return new URL(href, "http://localhost").searchParams;
}

const baseFilters: AttendanceFilterLinkState = {
  location: "loc-1",
  courseName: "",
  courseId: "course-1",
  status: "SCHEDULED",
  presetKey: undefined,
  fromParam: "2026-01-01",
  toParam: "2026-01-31",
  needsMarking: false,
};

describe("buildAttendanceFilterLinks", () => {
  it("clears the course scope without dropping dates or other filters", () => {
    const links = buildAttendanceFilterLinks(baseFilters);
    const params = paramsOf(links.clearCourseScopeHref);

    expect(params.get("courseId")).toBeNull();
    expect(params.get("course")).toBeNull();
    expect(params.get("from")).toBe("2026-01-01");
    expect(params.get("to")).toBe("2026-01-31");
    expect(params.get("location")).toBe("loc-1");
    expect(params.get("status")).toBe("SCHEDULED");
    expect(params.get("needsMarking")).toBeNull();
  });

  it("preserves dates when enabling and clearing the needs-marking filter", () => {
    const enabledParams = paramsOf(
      buildAttendanceFilterLinks({
        ...baseFilters,
        courseId: "",
        needsMarking: false,
      }).needsMarkingHref,
    );
    expect(enabledParams.get("needsMarking")).toBe("1");
    expect(enabledParams.get("from")).toBe("2026-01-01");
    expect(enabledParams.get("to")).toBe("2026-01-31");
    expect(enabledParams.get("status")).toBe("SCHEDULED");

    const clearedParams = paramsOf(
      buildAttendanceFilterLinks({
        ...baseFilters,
        courseId: "",
        needsMarking: true,
      }).needsMarkingHref,
    );
    expect(clearedParams.get("needsMarking")).toBeNull();
    expect(clearedParams.get("from")).toBe("2026-01-01");
    expect(clearedParams.get("to")).toBe("2026-01-31");
    expect(clearedParams.get("status")).toBe("SCHEDULED");
  });

  it("keeps an active preset instead of explicit dates", () => {
    const links = buildAttendanceFilterLinks({
      ...baseFilters,
      presetKey: "last4weeks",
      needsMarking: true,
    });
    const scopeParams = paramsOf(links.clearCourseScopeHref);
    expect(scopeParams.get("preset")).toBe("last4weeks");
    expect(scopeParams.get("from")).toBeNull();
    expect(scopeParams.get("to")).toBeNull();
    expect(scopeParams.get("needsMarking")).toBe("1");

    const presetParams = paramsOf(links.presetHref("today"));
    expect(presetParams.get("preset")).toBe("today");
    expect(presetParams.get("from")).toBeNull();
    expect(presetParams.get("to")).toBeNull();
    expect(presetParams.get("needsMarking")).toBe("1");
  });

  it("drops invalid explicit dates instead of pinning them in links", () => {
    const params = paramsOf(
      buildAttendanceFilterLinks({
        ...baseFilters,
        fromParam: "not-a-date",
        toParam: "2026-02-31",
      }).clearCourseScopeHref,
    );
    expect(params.get("from")).toBeNull();
    expect(params.get("to")).toBeNull();
  });
});
