import { describe, expect, it } from "vitest";

import { normalizeHexColor, readDirectiveColor } from "./directives";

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
