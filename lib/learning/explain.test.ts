import { describe, expect, it } from "vitest";

import type { LearnerRank, LearningAccess, LearningRule } from "./access";
import { assessRulesForRanks, findBlockingAncestor } from "./explain";

const ranks = new Map<string, LearnerRank>([
  [
    "karate",
    {
      disciplineId: "karate",
      enrolled: true,
      currentOrder: 2,
      currentBeltName: "Yellow",
    },
  ],
]);

const rules: LearningRule[] = [
  {
    disciplineId: "karate",
    disciplineName: "Karate",
    minimumBeltId: "green",
    minimumBeltName: "Green",
    minimumOrder: 4,
  },
  {
    disciplineId: "karate",
    disciplineName: "Karate",
    minimumBeltId: null,
    minimumBeltName: null,
    minimumOrder: null,
  },
  {
    disciplineId: "judo",
    disciplineName: "Judo",
    minimumBeltId: null,
    minimumBeltName: null,
    minimumOrder: null,
  },
];

describe("assessRulesForRanks", () => {
  it("reports enrollment, current belt and whether each rule passes", () => {
    const result = assessRulesForRanks(rules, ranks);
    expect(result[0]).toMatchObject({
      disciplineName: "Karate",
      minimumBeltName: "Green",
      enrolled: true,
      currentBeltName: "Yellow",
      meets: false,
    });
    expect(result[1]).toMatchObject({ meets: true });
    expect(result[2]).toMatchObject({
      disciplineName: "Judo",
      enrolled: false,
      currentBeltName: null,
      meets: false,
    });
  });
});

describe("findBlockingAncestor", () => {
  const pages = new Map([
    ["root", { id: "root", parentId: null, title: "Basics" }],
    ["child", { id: "child", parentId: "root", title: "Kata" }],
  ]);

  it("returns the first non-visible ancestor", () => {
    const effective = new Map<string, LearningAccess>([
      ["root", { state: "LOCKED", required: null }],
      ["child", { state: "LOCKED", required: null }],
    ]);
    expect(findBlockingAncestor("child", pages, effective)).toEqual({
      pageId: "root",
      title: "Basics",
      state: "LOCKED",
    });
  });

  it("returns null when all ancestors are visible", () => {
    const effective = new Map<string, LearningAccess>([
      ["root", { state: "VISIBLE", required: null }],
      ["child", { state: "VISIBLE", required: null }],
    ]);
    expect(findBlockingAncestor("child", pages, effective)).toBeNull();
  });
});
