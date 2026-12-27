import { describe, expect, it } from "vitest";

import {
  parseTrialStage,
  parseTrialView,
  TRIAL_STAGES,
  TRIAL_VIEWS,
} from "./trial";

describe("parseTrialStage", () => {
  it("accepts known stages and drops unknown values", () => {
    for (const stage of TRIAL_STAGES) {
      expect(parseTrialStage(stage)).toBe(stage);
    }
    expect(parseTrialStage("bogus")).toBeUndefined();
    expect(parseTrialStage(undefined)).toBeUndefined();
  });
});

describe("parseTrialView", () => {
  it("accepts list and board and defaults to list", () => {
    for (const view of TRIAL_VIEWS) {
      expect(parseTrialView(view)).toBe(view);
    }
    expect(parseTrialView("kanban")).toBe("list");
    expect(parseTrialView(undefined)).toBe("list");
  });
});
