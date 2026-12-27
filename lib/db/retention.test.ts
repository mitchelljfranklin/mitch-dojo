import { describe, expect, it } from "vitest";

import {
  atRiskThreshold,
  daysSinceLastTrained,
  isAtRiskStudent,
  utcMidnightOf,
} from "./retention";

describe("retention helpers", () => {
  const now = new Date(2026, 11, 27, 15, 30);

  it("computes the at-risk threshold as midnight N days before today", () => {
    const threshold = atRiskThreshold(now, 14);
    expect(threshold.toISOString()).toBe(
      utcMidnightOf(new Date(2026, 11, 13)).toISOString(),
    );
  });

  it("treats 13 days without training as safe and 14 days as at risk", () => {
    const thirteenDaysAgo = new Date(2026, 11, 14, 0, 0);
    const fourteenDaysAgo = new Date(2026, 11, 13, 0, 0);
    const joinedLongAgo = new Date(2026, 0, 1);

    expect(
      isAtRiskStudent(
        { lastAttendedAt: thirteenDaysAgo, joinedAt: joinedLongAgo },
        now,
      ),
    ).toBe(false);
    expect(
      isAtRiskStudent(
        { lastAttendedAt: fourteenDaysAgo, joinedAt: joinedLongAgo },
        now,
      ),
    ).toBe(true);
  });

  it("falls back to joinedAt for students who have never trained", () => {
    expect(daysSinceLastTrained(null, new Date(2026, 11, 20, 9, 0), now)).toBe(
      7,
    );
    expect(daysSinceLastTrained(null, new Date(2026, 11, 1, 9, 0), now)).toBe(
      26,
    );
  });
});
