import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isLearningEnabled: vi.fn(async () => false),
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/settings", () => ({
  isLearningEnabled: mocks.isLearningEnabled,
}));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

const { POST } = await import("./route");

describe("POST /api/learning/uploads", () => {
  it("returns 404 without reading auth while learning is disabled", async () => {
    const response = await POST(
      new Request("http://localhost/api/learning/uploads", { method: "POST" }),
    );
    expect(response.status).toBe(404);
    expect(mocks.getCurrentUser).not.toHaveBeenCalled();
  });
});
