import { describe, expect, it } from "vitest";

import {
  findFirstVisibleContent,
  findVisibleContentById,
  orderLearningPageOptions,
  type LearningPageOption,
  type NavigationNode,
} from "./tree";

function page(
  id: string,
  parentId: string | null = null,
  sortOrder = 0,
  title = id,
): LearningPageOption {
  return { id, title, parentId, kind: "CONTENT", sortOrder };
}

describe("orderLearningPageOptions", () => {
  it("orders depth-first, siblings by sort order then title", () => {
    const ordered = orderLearningPageOptions([
      page("child-b", "group", 2),
      page("root-b", null, 20),
      page("group", null, 10, "Group"),
      page("root-a", null, 10, "Alpha"),
      page("child-a", "group", 1),
      page("grandchild", "child-a", 0),
    ]);

    expect(ordered.map((entry) => `${entry.title}:${entry.depth}`)).toEqual([
      "Alpha:0",
      "Group:0",
      "child-a:1",
      "grandchild:2",
      "child-b:1",
      "root-b:0",
    ]);
  });

  it("keeps an orphaned page visible at the root", () => {
    const ordered = orderLearningPageOptions([
      page("orphan", "missing"),
      page("root"),
    ]);

    expect(ordered.map((entry) => entry.id)).toEqual(["root", "orphan"]);
  });
});

describe("findFirstVisibleContent", () => {
  function node(
    overrides: Partial<NavigationNode> & { id: string },
  ): NavigationNode {
    return {
      kind: "CONTENT",
      slug: overrides.id,
      title: overrides.id,
      summary: null,
      state: "VISIBLE",
      children: [],
      ...overrides,
    };
  }

  it("skips locked pages and groups, returning the first unlocked content", () => {
    const nodes = [
      node({ id: "locked-first", state: "LOCKED" }),
      node({ id: "schedule", kind: "SCHEDULE", slug: null }),
      node({
        id: "group",
        kind: "GROUP",
        slug: null,
        children: [
          node({ id: "locked-child", state: "LOCKED" }),
          node({ id: "open-child" }),
        ],
      }),
    ];
    expect(findFirstVisibleContent(nodes)?.id).toBe("open-child");
  });

  it("returns null when nothing is unlocked", () => {
    expect(
      findFirstVisibleContent([
        node({ id: "locked", state: "LOCKED" }),
        node({ id: "group", kind: "GROUP", slug: null }),
      ]),
    ).toBeNull();
  });

  it("finds only visible unlocked content by page id", () => {
    const nodes = [
      node({ id: "locked", state: "LOCKED" }),
      node({
        id: "group",
        kind: "GROUP",
        slug: null,
        children: [node({ id: "open-child" })],
      }),
    ];
    expect(findVisibleContentById(nodes, "open-child")?.id).toBe("open-child");
    expect(findVisibleContentById(nodes, "locked")).toBeNull();
    expect(findVisibleContentById(nodes, "missing")).toBeNull();
    expect(findVisibleContentById(nodes, null)).toBeNull();
  });
});
