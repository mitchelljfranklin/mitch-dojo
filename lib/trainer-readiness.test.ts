import { describe, expect, it } from "vitest";

import {
  matchesTrainerVerificationFilter,
  summarizeVerificationReadiness,
  trainerNeedsVerificationAttention,
} from "./trainer-readiness";

const counts = (expired = 0, expiring = 0, missing = 0) => ({
  expired,
  expiring,
  missing,
});

describe("trainer verification readiness", () => {
  it("excludes inactive trainers from readiness totals and attention", () => {
    const trainers = [
      { isActive: true, verifications: counts(1, 2, 1) },
      { isActive: false, verifications: counts(3, 4, 5) },
    ];

    expect(summarizeVerificationReadiness(trainers)).toEqual({
      expired: 1,
      expiring: 2,
      missing: 1,
      attention: 1,
    });
    expect(
      trainerNeedsVerificationAttention({
        isActive: false,
        verifications: counts(1),
      }),
    ).toBe(false);
  });

  it("attention filter returns active trainers with required-credential counts", () => {
    const clean = { isActive: true, verifications: counts() };
    const attention = { isActive: true, verifications: counts(0, 1, 0) };
    const inactive = { isActive: false, verifications: counts(2) };

    expect(matchesTrainerVerificationFilter(clean, "attention")).toBe(false);
    expect(matchesTrainerVerificationFilter(attention, "attention")).toBe(true);
    expect(matchesTrainerVerificationFilter(inactive, "attention")).toBe(false);
    expect(matchesTrainerVerificationFilter(clean, "valid")).toBe(true);
    expect(matchesTrainerVerificationFilter(attention, "valid")).toBe(false);
    expect(matchesTrainerVerificationFilter(attention, "expiring")).toBe(true);
    expect(matchesTrainerVerificationFilter(clean, "expired")).toBe(false);
  });
});
