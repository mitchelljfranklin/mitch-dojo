import { describe, expect, it } from "vitest";

import {
  CHECKIN_UNDO_WINDOW_SECONDS,
  canUndoCheckin,
  isCheckedInStatus,
} from "./checkin-rules";

describe("isCheckedInStatus", () => {
  it("treats present and late as checked in", () => {
    expect(isCheckedInStatus("PRESENT")).toBe(true);
    expect(isCheckedInStatus("LATE")).toBe(true);
    expect(isCheckedInStatus("EXCUSED")).toBe(false);
    expect(isCheckedInStatus("ABSENT")).toBe(false);
  });
});

describe("canUndoCheckin", () => {
  const now = new Date("2026-01-10T18:00:00.000Z");
  const fresh = new Date(now.getTime() - 30_000);

  it("allows undoing a recent kiosk check-in", () => {
    expect(
      canUndoCheckin(
        { status: "PRESENT", source: "CHECKIN", markedAt: fresh },
        now,
      ),
    ).toBe(true);
  });

  it("refuses after the undo window", () => {
    const old = new Date(
      now.getTime() - (CHECKIN_UNDO_WINDOW_SECONDS + 1) * 1_000,
    );
    expect(
      canUndoCheckin(
        { status: "PRESENT", source: "CHECKIN", markedAt: old },
        now,
      ),
    ).toBe(false);
  });

  it("never allows undoing staff or non-present marks", () => {
    expect(
      canUndoCheckin(
        { status: "PRESENT", source: "MANUAL", markedAt: fresh },
        now,
      ),
    ).toBe(false);
    expect(
      canUndoCheckin(
        { status: "LATE", source: "CHECKIN", markedAt: fresh },
        now,
      ),
    ).toBe(false);
    expect(
      canUndoCheckin(
        { status: "EXCUSED", source: "MANUAL", markedAt: fresh },
        now,
      ),
    ).toBe(false);
    expect(canUndoCheckin(null, now)).toBe(false);
  });
});
