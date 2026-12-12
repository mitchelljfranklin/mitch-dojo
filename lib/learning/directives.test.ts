import { describe, expect, it } from "vitest";

import {
  buildCenterDirective,
  buildColorDirective,
  colorSelectionProblem,
  normalizeHexColor,
  readDirectiveColor,
} from "./directives";

describe("normalizeHexColor", () => {
  it("accepts 3- and 6-digit hex colours with or without a hash", () => {
    expect(normalizeHexColor("#C81E1E")).toBe("#c81e1e");
    expect(normalizeHexColor("c81e1e")).toBe("#c81e1e");
    expect(normalizeHexColor("#f00")).toBe("#f00");
  });

  it("rejects anything that could inject CSS", () => {
    expect(normalizeHexColor("red; background:url(x)")).toBeNull();
    expect(normalizeHexColor("#12345")).toBeNull();
    expect(normalizeHexColor("")).toBeNull();
    expect(normalizeHexColor(undefined)).toBeNull();
  });
});

describe("readDirectiveColor", () => {
  it("supports both the id shorthand and an explicit color attribute", () => {
    expect(readDirectiveColor({ id: "c81e1e" })).toBe("#c81e1e");
    expect(readDirectiveColor({ color: "#c81e1e" })).toBe("#c81e1e");
    expect(readDirectiveColor({ color: "blue" })).toBeNull();
  });
});

describe("buildColorDirective", () => {
  it("wraps the selected markdown and normalizes the colour", () => {
    expect(buildColorDirective("hikite", "#C81E1E")).toBe(
      ':color[hikite]{color="#c81e1e"}',
    );
  });

  it("preserves bold markdown inside the colour span", () => {
    expect(buildColorDirective("**hikite**", "#c81e1e")).toBe(
      ':color[**hikite**]{color="#c81e1e"}',
    );
  });

  it("refuses an empty selection", () => {
    expect(buildColorDirective("  ", "#c81e1e")).toBeNull();
  });

  it("refuses an invalid colour", () => {
    expect(buildColorDirective("hikite", "url(evil)")).toBeNull();
  });

  it("refuses a selection that spans multiple blocks", () => {
    expect(buildColorDirective("first\n\nsecond", "#c81e1e")).toBeNull();
  });

  it("refuses a selection with an unmatched bracket", () => {
    expect(buildColorDirective("a ] b", "#c81e1e")).toBeNull();
    expect(buildColorDirective("a [ b", "#c81e1e")).toBeNull();
  });
});

describe("colorSelectionProblem", () => {
  it("detects blank lines and unbalanced brackets", () => {
    expect(colorSelectionProblem("first\n\nsecond")).toBe("blocks");
    expect(colorSelectionProblem("a ] b")).toBe("brackets");
    expect(colorSelectionProblem("a [ b")).toBe("brackets");
    expect(colorSelectionProblem("first\nsecond")).toBeNull();
    expect(colorSelectionProblem("single paragraph")).toBeNull();
    expect(colorSelectionProblem("[link](https://example.com)")).toBeNull();
    expect(colorSelectionProblem("\\[escaped\\]")).toBeNull();
  });
});

describe("buildCenterDirective", () => {
  it("wraps the selected markdown in a centered block", () => {
    expect(buildCenterDirective("Welcome", "Fallback")).toBe(
      "\n:::center\nWelcome\n:::\n",
    );
  });

  it("uses the fallback when nothing is selected", () => {
    expect(buildCenterDirective("", "Fallback")).toBe(
      "\n:::center\nFallback\n:::\n",
    );
  });

  it("uses a longer fence around nested directives", () => {
    expect(buildCenterDirective(":::note\nHi\n:::", "Fallback")).toBe(
      "\n::::center\n:::note\nHi\n:::\n::::\n",
    );
  });
});
