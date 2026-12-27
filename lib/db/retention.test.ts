import { describe, expect, it } from "vitest";

import {
  atRiskJoinCutoff,
  atRiskStudentWhere,
  atRiskThreshold,
  daysSinceLastTrained,
  isAtRiskStudent,
  utcMidnightOf,
} from "./retention";

function withTimezone(timezone: string, run: () => void) {
  const previous = process.env.TZ;
  process.env.TZ = timezone;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

describe("retention helpers", () => {
  const now = new Date(2026, 11, 27, 15, 30);

  it("computes the at-risk threshold as midnight N days before today", () => {
    const threshold = atRiskThreshold(now, 14);
    expect(threshold.toISOString()).toBe(
      utcMidnightOf(new Date(2026, 11, 13)).toISOString(),
    );
  });

  it("treats 13 days without training as safe and 14 days as at risk", () => {
    const thirteenDaysAgo = new Date(Date.UTC(2026, 11, 14, 0, 0));
    const fourteenDaysAgo = new Date(Date.UTC(2026, 11, 13, 0, 0));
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

  it.each(["America/New_York", "Asia/Tokyo"])(
    "agrees on the 14-day boundary in %s",
    (timezone) => {
      withTimezone(timezone, () => {
        const localNow = new Date(2026, 11, 27, 23, 0);
        const joinedLongAgo = new Date(2026, 0, 1);

        // Session dates are UTC-midnight calendar keys.
        const exactlyFourteenDays = new Date(Date.UTC(2026, 11, 13));
        const thirteenDays = new Date(Date.UTC(2026, 11, 14));
        expect(
          isAtRiskStudent(
            { lastAttendedAt: exactlyFourteenDays, joinedAt: joinedLongAgo },
            localNow,
          ),
        ).toBe(true);
        expect(
          isAtRiskStudent(
            { lastAttendedAt: thirteenDays, joinedAt: joinedLongAgo },
            localNow,
          ),
        ).toBe(false);
        expect(
          daysSinceLastTrained(exactlyFourteenDays, joinedLongAgo, localNow),
        ).toBe(14);

        // joinedAt uses a real local-midnight cutoff.
        const joinCutoff = atRiskJoinCutoff(localNow, 14);
        expect(joinCutoff.getHours()).toBe(0);
        expect(joinCutoff.getDate()).toBe(14);
        expect(
          isAtRiskStudent(
            {
              lastAttendedAt: null,
              joinedAt: new Date(2026, 11, 14, 0, 30),
            },
            localNow,
          ),
        ).toBe(false);
        expect(
          isAtRiskStudent(
            {
              lastAttendedAt: null,
              joinedAt: new Date(2026, 11, 13, 23, 30),
            },
            localNow,
          ),
        ).toBe(true);

        const where = atRiskStudentWhere(localNow, 14);
        expect(where.joinedAt).toEqual({ lt: joinCutoff });
        expect(atRiskThreshold(localNow, 14).toISOString()).toBe(
          "2026-12-13T00:00:00.000Z",
        );
      });
    },
  );
});
