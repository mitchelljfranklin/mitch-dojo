import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isLearningEnabled: vi.fn(async () => false),
  getCurrentUser: vi.fn(),
}));

function uploadForm(fileName: string, pageId = "page-1") {
  const form = new FormData();
  form.set("pageId", pageId);
  form.set(
    "file",
    new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], fileName, {
      type: "image/png",
    }),
  );
  return form;
}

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

  it("rejects over-long file names and page ids before saving", async () => {
    mocks.isLearningEnabled.mockResolvedValue(true);
    mocks.getCurrentUser.mockResolvedValue({
      id: "staff-1",
      permissions: ["learning:author"],
    });
    const longName = await POST(
      new Request("http://localhost/api/learning/uploads", {
        method: "POST",
        body: uploadForm("x".repeat(201) + ".png"),
      }),
    );
    expect(longName.status).toBe(400);
    expect(await longName.text()).toBe("File name is too long");

    const longPageId = await POST(
      new Request("http://localhost/api/learning/uploads", {
        method: "POST",
        body: uploadForm("image.png", "p".repeat(65)),
      }),
    );
    expect(longPageId.status).toBe(400);
    expect(await longPageId.text()).toBe("Invalid page");
  });
});
