import { describe, expect, it } from "vitest";

import {
  getLearningLastPage,
  parseLearningLastPages,
  withLearningLastPage,
} from "./resume";

describe("learning resume cookie", () => {
  it("updates one student's last page while preserving others", () => {
    const raw = JSON.stringify({ "student-1": "page-1" });
    const next = withLearningLastPage(raw, "student-2", "page-2");
    expect(parseLearningLastPages(next)).toEqual({
      "student-1": "page-1",
      "student-2": "page-2",
    });
    expect(getLearningLastPage(next, "student-2")).toBe("page-2");
  });

  it("replaces an existing page for the same student", () => {
    const raw = withLearningLastPage(undefined, "student-1", "page-1");
    const next = withLearningLastPage(raw, "student-1", "page-2");
    expect(parseLearningLastPages(next)).toEqual({ "student-1": "page-2" });
  });

  it("ignores malformed cookie values and bounds stored entries", () => {
    expect(parseLearningLastPages("not json")).toEqual({});
    expect(parseLearningLastPages('{"student-1": 3}')).toEqual({});
    let raw: string | undefined;
    for (let index = 0; index < 25; index += 1) {
      raw = withLearningLastPage(raw, `student-${index}`, `page-${index}`);
    }
    const parsed = parseLearningLastPages(raw);
    expect(Object.keys(parsed)).toHaveLength(20);
    expect(parsed["student-24"]).toBe("page-24");
    expect(parsed["student-0"]).toBeUndefined();
  });
});
