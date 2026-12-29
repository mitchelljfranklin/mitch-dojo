import { describe, expect, it } from "vitest";

import { evaluateLearningHealth, type LearningHealthPage } from "./health";

function page(overrides: Partial<LearningHealthPage> = {}): LearningHealthPage {
  return {
    id: "page",
    title: "Page",
    kind: "CONTENT",
    status: "PUBLISHED",
    parentId: null,
    isHome: false,
    ...overrides,
  };
}

const healthy = [
  page({ id: "home", title: "Welcome", isHome: true }),
  page({ id: "group", title: "Journey", kind: "GROUP" }),
  page({ id: "child", title: "White belt", parentId: "group" }),
  page({ id: "schedule", title: "Schedule", kind: "SCHEDULE" }),
];

describe("evaluateLearningHealth", () => {
  it("reports nothing for a healthy tree", () => {
    expect(evaluateLearningHealth(healthy)).toEqual([]);
  });

  it("flags a published page under a draft parent", () => {
    const pages = [
      ...healthy,
      page({ id: "draft", title: "Draft", status: "DRAFT" }),
      page({ id: "orphan", title: "Orphan", parentId: "draft" }),
    ];
    expect(evaluateLearningHealth(pages)).toContainEqual({
      code: "publishedUnderDraft",
      pageId: "orphan",
      title: "Orphan",
      fixHref: "/admin/learning/orphan",
    });
  });

  it("flags a published page under a draft grandparent", () => {
    const pages = [
      ...healthy,
      page({ id: "draftRoot", title: "Draft", status: "DRAFT" }),
      page({
        id: "draftChild",
        title: "Group",
        kind: "GROUP",
        parentId: "draftRoot",
      }),
      page({ id: "draftLeaf", title: "Leaf", parentId: "draftChild" }),
    ];
    const issues = evaluateLearningHealth(pages);
    expect(issues).toContainEqual({
      code: "publishedUnderDraft",
      pageId: "draftChild",
      title: "Group",
      fixHref: "/admin/learning/draftChild",
    });
    expect(issues).toContainEqual({
      code: "publishedUnderDraft",
      pageId: "draftLeaf",
      title: "Leaf",
      fixHref: "/admin/learning/draftLeaf",
    });
  });

  it("flags an empty published group but not a draft group", () => {
    const pages = [
      ...healthy,
      page({ id: "empty", title: "Empty", kind: "GROUP" }),
      page({
        id: "draftGroup",
        title: "Draft group",
        kind: "GROUP",
        status: "DRAFT",
      }),
    ];
    const issues = evaluateLearningHealth(pages);
    expect(issues).toContainEqual({
      code: "emptyGroup",
      pageId: "empty",
      title: "Empty",
      fixHref: "/admin/learning?parentId=empty#new-page",
    });
    expect(issues.some((issue) => issue.pageId === "draftGroup")).toBe(false);
  });

  it("allows four levels and flags pages deeper than four", () => {
    const pages = [
      ...healthy,
      page({ id: "a", title: "A" }),
      page({ id: "b", title: "B", parentId: "a" }),
      page({ id: "c", title: "C", parentId: "b" }),
      page({ id: "d", title: "D", parentId: "c" }),
      page({ id: "e", title: "E", parentId: "d" }),
    ];
    const issues = evaluateLearningHealth(pages);
    expect(issues.some((issue) => issue.pageId === "d")).toBe(false);
    expect(issues).toContainEqual({
      code: "depth",
      pageId: "e",
      title: "E",
      fixHref: "/admin/learning/e",
    });
  });

  it("flags duplicate schedule pages once", () => {
    const issues = evaluateLearningHealth([
      ...healthy,
      page({ id: "schedule2", title: "Schedule 2", kind: "SCHEDULE" }),
    ]);
    expect(
      issues.filter((issue) => issue.code === "duplicateSchedule"),
    ).toEqual([
      {
        code: "duplicateSchedule",
        pageId: null,
        title: null,
        fixHref: "/admin/learning/schedule",
        offendingPages: [
          { id: "schedule", title: "Schedule" },
          { id: "schedule2", title: "Schedule 2" },
        ],
      },
    ]);
  });

  it("flags a missing or unpublished home page", () => {
    expect(
      evaluateLearningHealth([
        page({ id: "home", title: "Welcome", status: "DRAFT", isHome: true }),
        page({ id: "group", title: "Journey", kind: "GROUP" }),
        page({ id: "child", title: "White belt", parentId: "group" }),
        page({ id: "schedule", title: "Schedule", kind: "SCHEDULE" }),
      ]),
    ).toContainEqual({
      code: "homeUnpublished",
      pageId: "home",
      title: "Welcome",
      fixHref: "/admin/learning/home",
    });

    expect(
      evaluateLearningHealth([
        page({ id: "group", title: "Journey", kind: "GROUP" }),
        page({ id: "child", title: "White belt", parentId: "group" }),
        page({ id: "schedule", title: "Schedule", kind: "SCHEDULE" }),
      ]),
    ).toContainEqual({
      code: "homeMissing",
      pageId: null,
      title: null,
      fixHref: "/admin/learning#page-tree",
    });
  });

  it("flags a published schedule page when no active/trial student is linked to it", () => {
    expect(
      evaluateLearningHealth(healthy, { linkedScheduleStudents: 0 }),
    ).toContainEqual({
      code: "scheduleNoLinkedStudents",
      pageId: "schedule",
      title: "Schedule",
      fixHref: "/students",
    });

    expect(
      evaluateLearningHealth(healthy, { linkedScheduleStudents: 2 }).some(
        (issue) => issue.code === "scheduleNoLinkedStudents",
      ),
    ).toBe(false);
    expect(
      evaluateLearningHealth(
        [
          page({ id: "home", title: "Welcome", isHome: true }),
          page({
            id: "draftSchedule",
            title: "Draft schedule",
            kind: "SCHEDULE",
            status: "DRAFT",
          }),
        ],
        { linkedScheduleStudents: 0 },
      ).some((issue) => issue.code === "scheduleNoLinkedStudents"),
    ).toBe(false);
  });

  it("flags a rule that lost its rank", () => {
    const issues = evaluateLearningHealth([
      ...healthy,
      page({ id: "broken", title: "Broken", ruleHasMissingBelt: true }),
    ]);
    expect(issues).toContainEqual({
      code: "missingRuleBelt",
      pageId: "broken",
      title: "Broken",
      fixHref: "/admin/learning/broken#rules",
    });
  });
});
