import { describe, expect, it } from "vitest";

import {
  buildCenterDirective,
  buildColorDirective,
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
    expect(buildColorDirective("hikite", "#C81E1E", "text")).toBe(
      ':color[hikite]{color="#c81e1e"}',
    );
  });

  it("falls back to the placeholder when nothing is selected", () => {
    expect(buildColorDirective("  ", "#c81e1e", "text")).toBe(
      ':color[text]{color="#c81e1e"}',
    );
  });

  it("refuses an invalid colour", () => {
    expect(buildColorDirective("hikite", "url(evil)", "text")).toBeNull();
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
});
