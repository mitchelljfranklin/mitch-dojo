import { describe, expect, it } from "vitest";

import { scoreRingDashOffset } from "./score-ring";

describe("scoreRingDashOffset", () => {
  it("returns the full circumference for missing scores", () => {
    const circumference = 2 * Math.PI * 20;
    expect(scoreRingDashOffset(null, 20)).toBe(circumference);
    expect(scoreRingDashOffset(undefined, 20)).toBe(circumference);
    expect(scoreRingDashOffset(Number.NaN, 20)).toBe(circumference);
  });

  it("clamps scores between 0 and 1", () => {
    const circumference = 2 * Math.PI * 20;
    expect(scoreRingDashOffset(1, 20)).toBe(0);
    expect(scoreRingDashOffset(2, 20)).toBe(0);
    expect(scoreRingDashOffset(0, 20)).toBe(circumference);
    expect(scoreRingDashOffset(-1, 20)).toBe(circumference);
    expect(scoreRingDashOffset(0.5, 20)).toBeCloseTo(circumference / 2);
  });
});
