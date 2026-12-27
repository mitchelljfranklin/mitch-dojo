import { describe, expect, it } from "vitest";

import {
  computeNextSchedulerRun,
  SCHEDULER_TICK_MINUTES,
} from "./scheduling-info";

describe("computeNextSchedulerRun", () => {
  it("adds the tick interval to the last run", () => {
    expect(SCHEDULER_TICK_MINUTES).toBe(5);
    expect(
      computeNextSchedulerRun("2026-12-27T10:00:00.000Z", true)?.toISOString(),
    ).toBe("2026-12-27T10:05:00.000Z");
  });

  it("returns null when the internal scheduler is off or there is no last run", () => {
    expect(
      computeNextSchedulerRun("2026-12-27T10:00:00.000Z", false),
    ).toBeNull();
    expect(computeNextSchedulerRun(null, true)).toBeNull();
    expect(computeNextSchedulerRun("not-a-date", true)).toBeNull();
  });
});
