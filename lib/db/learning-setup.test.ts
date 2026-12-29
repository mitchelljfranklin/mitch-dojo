import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pages: vi.fn(),
  schedulePage: vi.fn(),
  studentCount: vi.fn(),
  accountCount: vi.fn(),
  inviteCount: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    learningPage: { findMany: mocks.pages, findFirst: mocks.schedulePage },
    student: { count: mocks.studentCount },
    learnerAccount: { count: mocks.accountCount },
    learnerInvite: { count: mocks.inviteCount },
  },
}));

const { getLearningSetupState, hasLearningSchedulePage } =
  await import("./learning");

beforeEach(() => {
  mocks.pages.mockReset();
  mocks.schedulePage.mockReset();
  mocks.studentCount.mockReset();
  mocks.accountCount.mockReset();
  mocks.inviteCount.mockReset();
});

describe("hasLearningSchedulePage", () => {
  it("checks any schedule page and can exclude the page being edited", async () => {
    mocks.schedulePage.mockResolvedValueOnce({ id: "schedule-1" });
    await expect(hasLearningSchedulePage()).resolves.toBe(true);
    expect(mocks.schedulePage).toHaveBeenLastCalledWith({
      where: { kind: "SCHEDULE" },
      select: { id: true },
    });

    await expect(hasLearningSchedulePage("schedule-1")).resolves.toBe(false);
    expect(mocks.schedulePage).toHaveBeenLastCalledWith({
      where: { kind: "SCHEDULE", id: { not: "schedule-1" } },
      select: { id: true },
    });
  });
});

describe("getLearningSetupState", () => {
  it("evaluates published pages, linked students, active accounts and pending invites", async () => {
    mocks.pages.mockResolvedValue([
      { kind: "CONTENT", status: "PUBLISHED", isHome: true },
      { kind: "CONTENT", status: "DRAFT", isHome: false },
      { kind: "SCHEDULE", status: "PUBLISHED", isHome: false },
      { kind: "SCHEDULE", status: "DRAFT", isHome: false },
    ]);
    mocks.studentCount.mockResolvedValue(2);
    mocks.accountCount.mockResolvedValue(1);
    mocks.inviteCount.mockResolvedValue(0);

    await expect(getLearningSetupState()).resolves.toEqual({
      hasPublishedContent: true,
      hasHome: true,
      hasPublishedSchedule: true,
      hasLinkedStudent: true,
      hasLearnerAccess: true,
    });

    expect(mocks.studentCount).toHaveBeenCalledWith({
      where: {
        status: { in: ["ACTIVE", "TRIAL"] },
        disciplines: { some: {} },
        locations: { some: {} },
      },
    });
    expect(mocks.accountCount).toHaveBeenCalledWith({
      where: {
        disabled: false,
        OR: expect.any(Array),
      },
    });
    expect(mocks.inviteCount).toHaveBeenCalledWith({
      where: {
        acceptedAt: null,
        expiresAt: { gt: expect.any(Date) },
        OR: expect.any(Array),
      },
    });
  });

  it("returns false fields when nothing is set up and counts disabled accounts only", async () => {
    mocks.pages.mockResolvedValue([]);
    mocks.studentCount.mockResolvedValue(0);
    mocks.accountCount.mockResolvedValue(0);
    mocks.inviteCount.mockResolvedValue(0);

    await expect(getLearningSetupState()).resolves.toEqual({
      hasPublishedContent: false,
      hasHome: false,
      hasPublishedSchedule: false,
      hasLinkedStudent: false,
      hasLearnerAccess: false,
    });
  });

  it("accepts a pending invite as learner access without an active account", async () => {
    mocks.pages.mockResolvedValue([
      { kind: "CONTENT", status: "PUBLISHED", isHome: false },
    ]);
    mocks.studentCount.mockResolvedValue(0);
    mocks.accountCount.mockResolvedValue(0);
    mocks.inviteCount.mockResolvedValue(1);

    const state = await getLearningSetupState();
    expect(state.hasLearnerAccess).toBe(true);
    expect(state.hasPublishedContent).toBe(true);
    expect(state.hasHome).toBe(false);
  });
});
