import { describe, expect, it } from "vitest";

import {
  calculateTrialConversionRate,
  getDirectTrialStageTransitions,
  getFollowUpDueTrials,
  type TrialRow,
  type TrialStageValue,
} from "./trials";

function trial(
  overrides: Partial<TrialRow> & { stage: TrialStageValue },
): TrialRow {
  return {
    studentId: "student-1",
    name: "Mateo Garcia",
    photoKey: null,
    joinedAt: new Date(2026, 11, 1),
    daysInTrial: 26,
    lastAttendedAt: null,
    trialBookedFor: null,
    email: null,
    phone: null,
    guardianName: null,
    guardianEmail: null,
    guardianPhone: null,
    locationNames: [],
    disciplineNames: [],
    ...overrides,
  };
}

describe("calculateTrialConversionRate", () => {
  it("returns null until a trial is closed", () => {
    expect(calculateTrialConversionRate(0, 0)).toBeNull();
  });

  it("uses all-time converted and lost counts for the rate", () => {
    expect(calculateTrialConversionRate(0, 3)).toBe(0);
    expect(calculateTrialConversionRate(3, 0)).toBe(100);
    expect(calculateTrialConversionRate(2, 1)).toBe(67);
    expect(calculateTrialConversionRate(1, 2)).toBe(33);
  });
});

describe("getDirectTrialStageTransitions", () => {
  it("omits conversion and lost from inline dropdown options", () => {
    expect(getDirectTrialStageTransitions("NEW")).toEqual([
      "CONTACTED",
      "FIRST_CLASS",
    ]);
    expect(getDirectTrialStageTransitions("CONTACTED")).toEqual([
      "FIRST_CLASS",
      "NEW",
    ]);
    expect(getDirectTrialStageTransitions("FIRST_CLASS")).toEqual([
      "CONTACTED",
    ]);
    expect(getDirectTrialStageTransitions("LOST")).toEqual(["CONTACTED"]);
    expect(getDirectTrialStageTransitions("CONVERTED")).toEqual([]);
    expect(getDirectTrialStageTransitions("UNKNOWN")).toEqual([]);
  });
});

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

describe("getFollowUpDueTrials", () => {
  const now = new Date(2026, 11, 27, 15, 0);

  it.each(["America/New_York", "Asia/Tokyo"])(
    "keeps date-only anchors and wall-clock joinedAt aligned in %s",
    (timezone) => {
      withTimezone(timezone, () => {
        const localNow = new Date(2026, 11, 27, 15, 0);
        const rows = [
          trial({
            studentId: "booked-date-only",
            stage: "FIRST_CLASS",
            joinedAt: new Date(2026, 11, 26, 12, 0),
            trialBookedFor: new Date(Date.UTC(2026, 11, 23)),
          }),
          trial({
            studentId: "joined-wall-clock",
            stage: "FIRST_CLASS",
            joinedAt: new Date(2026, 11, 20, 23, 30),
          }),
          trial({
            studentId: "attended-date-only",
            stage: "FIRST_CLASS",
            lastAttendedAt: new Date(Date.UTC(2026, 11, 19)),
            joinedAt: new Date(2026, 11, 26, 12, 0),
          }),
        ];
        const due = getFollowUpDueTrials(rows, localNow, 3);
        expect(
          Object.fromEntries(
            due.map((row) => [row.trial.studentId, row.daysSince]),
          ),
        ).toEqual({
          "attended-date-only": 8,
          "joined-wall-clock": 7,
          "booked-date-only": 4,
        });
      });
    },
  );

  it("flags FIRST_CLASS leads past the window using attendance first", () => {
    const rows = [
      trial({
        studentId: "attended",
        stage: "FIRST_CLASS",
        lastAttendedAt: new Date(Date.UTC(2026, 11, 19)),
        trialBookedFor: new Date(Date.UTC(2026, 11, 10)),
      }),
      trial({
        studentId: "fresh",
        stage: "FIRST_CLASS",
        lastAttendedAt: new Date(Date.UTC(2026, 11, 25)),
      }),
      trial({
        studentId: "booked-only",
        stage: "FIRST_CLASS",
        trialBookedFor: new Date(Date.UTC(2026, 11, 23)),
      }),
      trial({
        studentId: "joined-only",
        stage: "FIRST_CLASS",
        joinedAt: new Date(2026, 11, 20),
      }),
      trial({
        studentId: "contacted",
        stage: "CONTACTED",
        joinedAt: new Date(2026, 10, 1),
      }),
    ];
    const due = getFollowUpDueTrials(rows, now, 3);
    expect(due.map((row) => row.trial.studentId)).toEqual([
      "attended",
      "joined-only",
      "booked-only",
    ]);
    expect(due[0]?.source).toBe("attended");
    expect(due[0]?.daysSince).toBe(8);
    expect(due[1]?.source).toBe("joined");
    expect(due[1]?.daysSince).toBe(7);
    expect(due[2]?.source).toBe("booked");
    expect(due[2]?.daysSince).toBe(4);
  });
});
