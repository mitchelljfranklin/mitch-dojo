import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isLearningEnabled: vi.fn(async () => false),
  getCurrentUser: vi.fn(),
  getLearnerSession: vi.fn(),
  listAccessibleStudents: vi.fn(),
  getStorage: vi.fn(),
  getLearningPageAccess: vi.fn(),
}));

vi.mock("@/lib/settings", () => ({
  isLearningEnabled: mocks.isLearningEnabled,
}));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock("@/lib/learner-auth", () => ({
  getLearnerSession: mocks.getLearnerSession,
}));
vi.mock("@/lib/db/learners", () => ({
  listAccessibleStudents: mocks.listAccessibleStudents,
}));
vi.mock("@/lib/storage", () => ({
  getStorage: mocks.getStorage,
}));
vi.mock("@/lib/db/learning", () => ({
  getLearningPageAccess: mocks.getLearningPageAccess,
}));
vi.mock("@/lib/permissions", () => ({
  hasPermission: vi.fn(() => false),
  PERMISSIONS: { LEARNING_VIEW: "learning:view" },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { learningAsset: { findUnique: vi.fn() } },
}));

const { GET } = await import("./route");

describe("GET /api/learning/assets/[assetId]", () => {
  it("returns 404 without reading auth or storage while learning is disabled", async () => {
    const response = await GET(
      new Request("http://localhost/api/learning/assets/asset-1"),
      { params: Promise.resolve({ assetId: "asset-1" }) },
    );
    expect(response.status).toBe(404);
    expect(mocks.getCurrentUser).not.toHaveBeenCalled();
    expect(mocks.getLearnerSession).not.toHaveBeenCalled();
    expect(mocks.getStorage).not.toHaveBeenCalled();
  });
});
