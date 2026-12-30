import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isLearningEnabled: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/settings", () => ({
  isLearningEnabled: mocks.isLearningEnabled,
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

const { requireLearningContentEnabled } = await import("./enabled");

describe("requireLearningContentEnabled", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to the member portal when learning content is disabled", async () => {
    mocks.isLearningEnabled.mockResolvedValue(false);

    await requireLearningContentEnabled();

    expect(mocks.redirect).toHaveBeenCalledWith("/portal");
  });

  it("allows the request through when learning content is enabled", async () => {
    mocks.isLearningEnabled.mockResolvedValue(true);

    await requireLearningContentEnabled();

    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
