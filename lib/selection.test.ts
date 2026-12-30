import { describe, expect, it } from "vitest";

import { pruneSelection, toggleSelection } from "./selection";

describe("list selection helpers", () => {
  it("drops selected ids that are no longer selectable on the current page", () => {
    expect([
      ...pruneSelection(new Set(["student-1", "student-2"]), ["student-2"]),
    ]).toEqual(["student-2"]);
  });

  it("does not let hidden ids reappear when toggling a visible row", () => {
    const next = toggleSelection(
      new Set(["student-1", "student-2"]),
      ["student-2", "student-3"],
      "student-3",
      true,
    );
    expect([...next].sort()).toEqual(["student-2", "student-3"]);
  });
});
