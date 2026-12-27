import { describe, expect, it } from "vitest";

import {
  parseTrainerStatusFilter,
  parseTrainerVerificationFilter,
  TRAINER_STATUS_FILTERS,
  TRAINER_VERIFICATION_FILTERS,
} from "./trainer";

describe("trainer filter parsers", () => {
  it("accepts known status filters and falls back to all", () => {
    for (const filter of TRAINER_STATUS_FILTERS) {
      expect(parseTrainerStatusFilter(filter)).toBe(filter);
    }
    expect(parseTrainerStatusFilter("bogus")).toBe("all");
    expect(parseTrainerStatusFilter(undefined)).toBe("all");
  });

  it("accepts known verification filters and falls back to all", () => {
    for (const filter of TRAINER_VERIFICATION_FILTERS) {
      expect(parseTrainerVerificationFilter(filter)).toBe(filter);
    }
    expect(parseTrainerVerificationFilter("bogus")).toBe("all");
    expect(parseTrainerVerificationFilter(undefined)).toBe("all");
  });
});
