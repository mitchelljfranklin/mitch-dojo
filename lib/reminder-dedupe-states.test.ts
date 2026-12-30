import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { notificationLog: { findMany: mocks.findMany } },
}));

const { loadReminderDedupeStates } = await import("./reminder-dedupe");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("loadReminderDedupeStates", () => {
  it("ignores abandoned SENDING claims but counts fresh ones and failures", async () => {
    const now = new Date("2026-12-30T12:00:00.000Z");
    mocks.findMany.mockResolvedValue([
      {
        assessmentId: "stale",
        status: "SENDING",
        sentAt: new Date("2026-12-30T11:50:00.000Z"),
      },
      {
        assessmentId: "stale",
        status: "FAILED",
        sentAt: new Date("2026-12-30T11:40:00.000Z"),
      },
      {
        assessmentId: "fresh",
        status: "SENDING",
        sentAt: new Date("2026-12-30T11:59:30.000Z"),
      },
      {
        assessmentId: "sent",
        status: "SENT",
        sentAt: new Date("2026-12-30T10:00:00.000Z"),
      },
    ]);

    const states = await loadReminderDedupeStates(
      ["stale", "fresh", "sent"],
      now,
    );

    expect(states.get("stale")).toEqual({ sent: false, attempts: 1 });
    expect(states.get("fresh")).toEqual({ sent: false, attempts: 1 });
    expect(states.get("sent")).toEqual({ sent: true, attempts: 1 });
  });
});
