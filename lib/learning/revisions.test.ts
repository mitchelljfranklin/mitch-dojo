import { describe, expect, it } from "vitest";

import {
  buildLearningPageRevisionSnapshot,
  parseLearningPageRevisionSnapshot,
} from "./revisions";

const PAGE = {
  title: "White Belt",
  menuLabel: "White",
  slug: "white-belt",
  summary: "First steps",
  bodyMarkdown: "# White Belt",
  videoId: "dQw4w9WgXcQ",
  kind: "CONTENT" as const,
  parentId: "group-1",
  sortOrder: 10,
  showInMenu: true,
  rules: [{ disciplineId: "karate", minimumBeltId: "red" }],
  studentGrants: [{ studentId: "student-1" }],
};

describe("learning page revision snapshots", () => {
  it("builds and parses a complete snapshot", () => {
    const snapshot = buildLearningPageRevisionSnapshot(PAGE);
    expect(snapshot).toEqual({
      title: "White Belt",
      menuLabel: "White",
      slug: "white-belt",
      summary: "First steps",
      bodyMarkdown: "# White Belt",
      videoId: "dQw4w9WgXcQ",
      kind: "CONTENT",
      parentId: "group-1",
      sortOrder: 10,
      showInMenu: true,
      rules: [{ disciplineId: "karate", minimumBeltId: "red" }],
      studentIds: ["student-1"],
    });
    expect(parseLearningPageRevisionSnapshot(snapshot)).toEqual(snapshot);
  });

  it("rejects malformed or incomplete stored snapshots", () => {
    expect(parseLearningPageRevisionSnapshot(null)).toBeNull();
    expect(parseLearningPageRevisionSnapshot({ title: "" })).toBeNull();
    expect(
      parseLearningPageRevisionSnapshot({
        ...buildLearningPageRevisionSnapshot(PAGE),
        kind: "BROKEN",
      }),
    ).toBeNull();
    expect(
      parseLearningPageRevisionSnapshot({
        ...buildLearningPageRevisionSnapshot(PAGE),
        slug: "Not A Valid Slug!",
      }),
    ).toBeNull();
  });
});
