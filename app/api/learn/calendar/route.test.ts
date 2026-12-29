import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isLearningEnabled: vi.fn(async () => false),
  getLearnerSession: vi.fn(),
}));

vi.mock("@/lib/settings", () => ({
  isLearningEnabled: mocks.isLearningEnabled,
}));
vi.mock("@/lib/learner-auth", () => ({
  getLearnerSession: mocks.getLearnerSession,
}));

const { GET } = await import("./route");

describe("GET /api/learn/calendar", () => {
  it("returns 404 without touching the session while learning is disabled", async () => {
    const response = await GET(
      new Request("http://localhost/api/learn/calendar"),
    );
    expect(response.status).toBe(404);
    expect(mocks.getLearnerSession).not.toHaveBeenCalled();
  });
});
