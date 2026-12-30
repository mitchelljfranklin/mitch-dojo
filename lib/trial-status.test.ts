import { describe, expect, it } from "vitest";

import { reconcileTrialStageForStatus } from "./trial-status";

describe("reconcileTrialStageForStatus", () => {
  const now = new Date("2026-12-30T00:00:00.000Z");

  it("initializes TRIAL students into the open pipeline and clears conversion", () => {
    expect(
      reconcileTrialStageForStatus({
        status: "TRIAL",
        trialStage: null,
        convertedAt: null,
        now,
      }),
    ).toEqual({ trialStage: "NEW", convertedAt: null });
    expect(
      reconcileTrialStageForStatus({
        status: "TRIAL",
        trialStage: "CONVERTED",
        convertedAt: now,
        now,
      }),
    ).toEqual({ trialStage: "NEW", convertedAt: null });
    expect(
      reconcileTrialStageForStatus({
        status: "TRIAL",
        trialStage: "CONTACTED",
        convertedAt: null,
        now,
      }),
    ).toEqual({});
  });

  it("converts open trials when an ACTIVE status is set", () => {
    expect(
      reconcileTrialStageForStatus({
        status: "ACTIVE",
        trialStage: "FIRST_CLASS",
        convertedAt: null,
        now,
      }),
    ).toEqual({ trialStage: "CONVERTED", convertedAt: now });
    expect(
      reconcileTrialStageForStatus({
        status: "ACTIVE",
        trialStage: "LOST",
        convertedAt: null,
        now,
      }),
    ).toEqual({ trialStage: "CONVERTED", convertedAt: now });
    expect(
      reconcileTrialStageForStatus({
        status: "ACTIVE",
        trialStage: "CONVERTED",
        convertedAt: null,
        now,
      }),
    ).toEqual({ convertedAt: now });
    expect(
      reconcileTrialStageForStatus({
        status: "ACTIVE",
        trialStage: null,
        convertedAt: null,
        now,
      }),
    ).toEqual({});
  });

  it("closes open trials when INACTIVE or ALUMNI is set", () => {
    for (const status of ["INACTIVE", "ALUMNI"] as const) {
      expect(
        reconcileTrialStageForStatus({
          status,
          trialStage: "NEW",
          convertedAt: null,
          now,
        }),
      ).toEqual({ trialStage: "LOST" });
      expect(
        reconcileTrialStageForStatus({
          status,
          trialStage: "CONVERTED",
          convertedAt: now,
          now,
        }),
      ).toEqual({});
    }
  });
});
