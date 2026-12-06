import { describe, expect, it } from "vitest";

import {
  combineAccess,
  evaluateLearningRules,
  resolveEffectiveAccess,
  type AccessTreePage,
  type LearnerRank,
  type LearningAccess,
  type LearningRule,
} from "./access";

const RANKS = new Map<string, LearnerRank>([
  [
    "karate",
    {
      disciplineId: "karate",
      enrolled: true,
      currentOrder: 2,
      currentBeltName: "Yellow",
    },
  ],
  [
    "jujitsu",
    {
      disciplineId: "jujitsu",
      enrolled: false,
      currentOrder: null,
      currentBeltName: null,
    },
  ],
]);

function rule(overrides: Partial<LearningRule> = {}): LearningRule {
  return {
    disciplineId: "karate",
    disciplineName: "Karate",
    minimumBeltId: "red",
    minimumBeltName: "Red",
    minimumOrder: 5,
    ...overrides,
  };
}

describe("evaluateLearningRules", () => {
  it("opens pages without rules to every learner", () => {
    expect(evaluateLearningRules([], RANKS)).toEqual({
      state: "VISIBLE",
      required: null,
    });
  });

  it("allows any rank when the minimum belt is null", () => {
    expect(
      evaluateLearningRules(
        [
          rule({
            minimumBeltId: null,
            minimumBeltName: null,
            minimumOrder: null,
          }),
        ],
        RANKS,
      ).state,
    ).toBe("VISIBLE");
  });

  it("hides pages for a discipline the learner does not train", () => {
    expect(
      evaluateLearningRules([rule({ disciplineId: "jujitsu" })], RANKS),
    ).toEqual({ state: "HIDDEN", required: null });
  });

  it("locks a page below the required rank with the required belt", () => {
    expect(evaluateLearningRules([rule()], RANKS)).toEqual({
      state: "LOCKED",
      required: { disciplineName: "Karate", beltName: "Red" },
    });
  });

  it("passes on any-of rules and picks the nearest locked rank", () => {
    expect(
      evaluateLearningRules(
        [
          rule({ disciplineId: "jujitsu", disciplineName: "Jujitsu" }),
          rule({
            minimumBeltId: "blue",
            minimumBeltName: "Blue",
            minimumOrder: 3,
          }),
          rule({
            minimumBeltId: "red",
            minimumBeltName: "Red",
            minimumOrder: 5,
          }),
        ],
        RANKS,
      ),
    ).toEqual({
      state: "LOCKED",
      required: { disciplineName: "Karate", beltName: "Blue" },
    });

    expect(
      evaluateLearningRules(
        [
          rule({
            minimumBeltId: "green",
            minimumBeltName: "Green",
            minimumOrder: 2,
          }),
          rule({
            minimumBeltId: "red",
            minimumBeltName: "Red",
            minimumOrder: 5,
          }),
        ],
        RANKS,
      ).state,
    ).toBe("VISIBLE");
  });

  it("locks a learner with no belt yet", () => {
    const noBelt = new Map<string, LearnerRank>([
      [
        "karate",
        {
          disciplineId: "karate",
          enrolled: true,
          currentOrder: null,
          currentBeltName: null,
        },
      ],
    ]);
    expect(evaluateLearningRules([rule()], noBelt)).toEqual({
      state: "LOCKED",
      required: { disciplineName: "Karate", beltName: "Red" },
    });
  });
});

describe("resolveEffectiveAccess", () => {
  const pages = new Map<string, AccessTreePage>([
    ["group", { id: "group", parentId: null, status: "PUBLISHED" }],
    ["child", { id: "child", parentId: "group", status: "PUBLISHED" }],
    ["draft", { id: "draft", parentId: null, status: "DRAFT" }],
    [
      "grandchild",
      { id: "grandchild", parentId: "draft", status: "PUBLISHED" },
    ],
  ]);
  const own = new Map<string, LearningAccess>([
    [
      "group",
      {
        state: "LOCKED",
        required: { disciplineName: "Karate", beltName: "Red" },
      },
    ],
    ["child", { state: "VISIBLE", required: null }],
    ["draft", { state: "VISIBLE", required: null }],
    ["grandchild", { state: "VISIBLE", required: null }],
  ]);

  it("inherits a locked ancestor", () => {
    expect(resolveEffectiveAccess("child", pages, own).state).toBe("LOCKED");
  });

  it("hides a published child under a draft ancestor", () => {
    expect(resolveEffectiveAccess("grandchild", pages, own).state).toBe(
      "HIDDEN",
    );
  });

  it("maximises hidden over locked over visible", () => {
    expect(
      combineAccess([
        { state: "VISIBLE", required: null },
        { state: "LOCKED", required: null },
      ]).state,
    ).toBe("LOCKED");
    expect(
      combineAccess([
        { state: "LOCKED", required: null },
        { state: "HIDDEN", required: null },
      ]).state,
    ).toBe("HIDDEN");
  });
});
