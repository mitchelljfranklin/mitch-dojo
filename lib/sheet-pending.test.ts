import { describe, expect, it } from "vitest";

import { createSheetPendingTracker } from "./sheet-pending";

describe("createSheetPendingTracker", () => {
  it("blocks closing while pending but still allows opening", () => {
    const tracker = createSheetPendingTracker();
    tracker.setPending("form", true);

    expect(tracker.isLocked()).toBe(true);
    expect(tracker.shouldBlockClose(false)).toBe(true);
    expect(tracker.shouldBlockClose(true)).toBe(false);
  });

  it("stays locked until every registered pending action settles", () => {
    const tracker = createSheetPendingTracker();
    tracker.setPending("first", true);
    tracker.setPending("second", true);

    tracker.setPending("first", false);
    expect(tracker.isLocked()).toBe(true);
    expect(tracker.shouldBlockClose(false)).toBe(true);

    tracker.setPending("second", false);
    expect(tracker.isLocked()).toBe(false);
    expect(tracker.shouldBlockClose(false)).toBe(false);
  });

  it("ignores duplicate registrations and allows closing once clear", () => {
    const tracker = createSheetPendingTracker();
    tracker.setPending("form", true);
    tracker.setPending("form", true);
    tracker.setPending("form", false);

    expect(tracker.isLocked()).toBe(false);
    expect(tracker.shouldBlockClose(false)).toBe(false);
  });
});
