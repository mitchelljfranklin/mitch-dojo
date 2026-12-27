import { describe, expect, it } from "vitest";

import {
  accentForDarkBackground,
  contrastRatio,
  fillContrastInfo,
  foregroundFor,
  relativeLuminance,
  textColorForTint,
} from "./theme-colors";

describe("relativeLuminance", () => {
  it("returns 1 for white and 0 for black", () => {
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 5);
    expect(relativeLuminance("#000000")).toBeCloseTo(0, 5);
  });
});

describe("contrastRatio", () => {
  it("computes the WCAG ratio", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });
});

describe("foregroundFor", () => {
  it("picks dark text on a light fill and light text on a dark fill", () => {
    expect(foregroundFor("#ffffff")).toBe("oklch(0.205 0 0)");
    expect(foregroundFor("#000000")).toBe("oklch(0.985 0 0)");
  });
});

describe("fillContrastInfo", () => {
  it("reports passing ratios for black and white fills", () => {
    const black = fillContrastInfo("#000000");
    expect(black.passesAA).toBe(true);
    expect(black.ratio).toBeGreaterThanOrEqual(4.5);

    const white = fillContrastInfo("#ffffff");
    expect(white.passesAA).toBe(true);
    expect(white.ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("reports a real failing ratio for a mid-tone fill instead of claiming AA", () => {
    const mid = fillContrastInfo("#767676");
    expect(mid.foregroundHex).toBe("#fafafa");
    expect(mid.ratio).toBeLessThan(4.5);
    expect(mid.passesAA).toBe(false);
  });
});

describe("textColorForTint", () => {
  it("clears 4.5:1 against both a light and a dark surface", () => {
    for (const tint of ["#4338ca", "#166534", "#b91c1c", "#92400e"]) {
      expect(
        contrastRatio(textColorForTint(tint, "#ffffff"), "#ffffff"),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(textColorForTint(tint, "#18181b"), "#18181b"),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps an already-readable tint unchanged", () => {
    expect(textColorForTint("#4338ca", "#ffffff")).toBe("#4338ca");
  });
});

describe("accentForDarkBackground", () => {
  it("lightens a dark tint until it clears the luminance floor", () => {
    const accent = accentForDarkBackground("#1e1b4b", 0.5);
    expect(relativeLuminance(accent)).toBeGreaterThanOrEqual(0.5);
  });
});
