import { describe, expect, it } from "vitest";

import { orderLearningPageOptions, type LearningPageOption } from "./tree";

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
