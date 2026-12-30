import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));

vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));

const { requireApiPermission } = await import("./api-auth");

describe("requireApiPermission", () => {
  it("returns 401 JSON when unauthenticated", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const result = await requireApiPermission("students:view");
    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(401);
    await expect((result as Response).json()).resolves.toEqual({
      error: "Unauthorized",
    });
  });

  it("returns 403 JSON when permission is missing", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      id: "u1",
      permissions: [],
    });
    const result = await requireApiPermission("students:view");
    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(403);
    await expect((result as Response).json()).resolves.toEqual({
      error: "Forbidden",
    });
  });

  it("returns the user when permission is granted", async () => {
    const user = { id: "u1", permissions: ["students:view"] };
    mocks.getCurrentUser.mockResolvedValue(user);
    await expect(requireApiPermission("students:view")).resolves.toBe(user);
  });
});
