import { describe, expect, it } from "vitest";

import {
  computeNextSchedulerRun,
  parseValidDate,
  SCHEDULER_TICK_MINUTES,
} from "./scheduling-info";

describe("parseValidDate", () => {
  it("returns a Date for valid ISO values and null for malformed values", () => {
    expect(parseValidDate("2026-12-27T10:00:00.000Z")?.toISOString()).toBe(
      "2026-12-27T10:00:00.000Z",
    );
    expect(parseValidDate("")).toBeNull();
    expect(parseValidDate(null)).toBeNull();
    expect(parseValidDate(undefined)).toBeNull();
    expect(parseValidDate("not-a-date")).toBeNull();
  });
});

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
