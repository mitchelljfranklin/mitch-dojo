import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  compare: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("bcryptjs", () => ({
  default: { compare: mocks.compare, hash: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
}));

const { verifyUserCredentials } = await import("./users");

describe("verifyUserCredentials", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.compare.mockResolvedValue(false);
  });

  it("runs a dummy bcrypt compare for passwordless SSO accounts", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "sso-1",
      email: "sso@example.test",
      passwordHash: "",
    });

    await expect(
      verifyUserCredentials("sso@example.test", "anything"),
    ).resolves.toBeNull();

    expect(mocks.compare).toHaveBeenCalledTimes(1);
    expect(mocks.compare.mock.calls[0][1]).toMatch(/^\$2[aby]\$12\$/);
  });

  it("compares local passwords against the stored hash", async () => {
    const hash = "$2b$12$realhashplaceholderaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    mocks.findUnique.mockResolvedValue({
      id: "user-1",
      email: "staff@example.test",
      passwordHash: hash,
    });
    mocks.compare.mockResolvedValue(true);

    await expect(
      verifyUserCredentials("staff@example.test", "password-12345"),
    ).resolves.toMatchObject({ id: "user-1" });
    expect(mocks.compare).toHaveBeenCalledWith("password-12345", hash);
  });
});
