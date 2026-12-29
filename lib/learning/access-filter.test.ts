import { describe, expect, it } from "vitest";

import {
  matchesLearningAccessFilter,
  matchesLearningAccessSearch,
  parseLearningAccessFilter,
  type LearningAccessFilter,
} from "./access-filter";

const NO_ACCESS = {
  accounts: [],
  pendingInvite: null,
};

const PENDING = {
  accounts: [],
  pendingInvite: { email: "pending@example.test" },
};

const LINKED = {
  accounts: [{ email: "linked@example.test", disabled: false }],
  pendingInvite: null,
};

const DISABLED = {
  accounts: [{ email: "disabled@example.test", disabled: true }],
  pendingInvite: null,
};

describe("parseLearningAccessFilter", () => {
  it("accepts valid filters and falls back to all", () => {
    expect(parseLearningAccessFilter("pending")).toBe("pending");
    expect(parseLearningAccessFilter("disabled")).toBe("disabled");
    expect(parseLearningAccessFilter(["linked", "pending"])).toBe("linked");
    expect(parseLearningAccessFilter("bogus")).toBe("all");
    expect(parseLearningAccessFilter(undefined)).toBe("all");
  });
});

describe("matchesLearningAccessFilter", () => {
  type Row = {
    accounts: { email: string; disabled: boolean }[];
    pendingInvite: { email: string } | null;
  };
  const rows: [string, Row][] = [
    ["none", NO_ACCESS],
    ["pending", PENDING],
    ["linked", LINKED],
    ["disabled", DISABLED],
  ];

  it("classifies each access state", () => {
    const expectations: Record<
      Exclude<LearningAccessFilter, "all">,
      string[]
    > = {
      linked: ["linked", "disabled"],
      pending: ["pending"],
      none: ["none"],
      disabled: ["disabled"],
    };
    for (const [filter, expected] of Object.entries(expectations)) {
      expect(
        rows
          .filter(([, row]) =>
            matchesLearningAccessFilter(row, filter as LearningAccessFilter),
          )
          .map(([name]) => name),
      ).toEqual(expected);
    }
    expect(
      rows.filter(([, row]) => matchesLearningAccessFilter(row, "all")),
    ).toHaveLength(rows.length);
  });
});

describe("matchesLearningAccessSearch", () => {
  const row = {
    firstName: "Maya",
    lastName: "Patel",
    email: "maya@example.test",
    guardianEmail: "parent@example.test",
    household: {
      name: "Patel Family",
      contactEmail: "household@example.test",
    },
    accounts: [{ email: "family@example.test", disabled: false }],
    pendingInvite: { email: "invite@example.test" },
  };

  it("matches names, emails, household and invite email", () => {
    expect(matchesLearningAccessSearch(row, "maya")).toBe(true);
    expect(matchesLearningAccessSearch(row, "parent@")).toBe(true);
    expect(matchesLearningAccessSearch(row, "patel family")).toBe(true);
    expect(matchesLearningAccessSearch(row, "household@example")).toBe(true);
    expect(matchesLearningAccessSearch(row, "family@example")).toBe(true);
    expect(matchesLearningAccessSearch(row, "invite@example")).toBe(true);
    expect(matchesLearningAccessSearch(row, "nobody")).toBe(false);
    expect(matchesLearningAccessSearch(row, "  ")).toBe(true);
  });
});
