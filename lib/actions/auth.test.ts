import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(),
  getClientIp: vi.fn(),
  headers: vi.fn(async () => new Headers()),
  findUserByEmail: vi.fn(),
  hasLocalPassword: vi.fn(),
  createPasswordResetToken: vi.fn(),
  sendEmail: vi.fn(),
  getOperationsSettings: vi.fn(),
  getOrganizationSettings: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ signOut: vi.fn() }));
vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: mocks.getClientIp }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/db/users", () => ({
  createPasswordResetToken: mocks.createPasswordResetToken,
  consumeResetToken: vi.fn(),
  findUserByEmail: mocks.findUserByEmail,
  hasLocalPassword: mocks.hasLocalPassword,
  resetUserPassword: vi.fn(),
}));
vi.mock("@/lib/email/mailer", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("@/lib/db/audit", () => ({
  logAudit: vi.fn(),
  AUDIT_ACTIONS: { RESET_PASSWORD: "RESET_PASSWORD" },
}));
vi.mock("@/lib/settings", () => ({
  getOperationsSettings: mocks.getOperationsSettings,
  getOrganizationSettings: mocks.getOrganizationSettings,
}));

const { sendResetEmailAction } = await import("./auth");

function form(email: string): FormData {
  const data = new FormData();
  data.set("email", email);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.headers.mockResolvedValue(new Headers());
  mocks.getClientIp.mockReturnValue("203.0.113.10");
  mocks.getOperationsSettings.mockResolvedValue({ passwordResetPerMin: 1 });
  mocks.getOrganizationSettings.mockResolvedValue({ name: "Test Dojo" });
  mocks.rateLimit.mockReturnValue(true);
  mocks.findUserByEmail.mockResolvedValue({
    id: "user-1",
    email: "first@example.test",
    passwordHash: "hash",
  });
  mocks.hasLocalPassword.mockReturnValue(true);
  mocks.createPasswordResetToken.mockResolvedValue("token-1");
  mocks.sendEmail.mockResolvedValue({ ok: true });
});

describe("sendResetEmailAction throttling", () => {
  it("keys the reset limit by client IP rather than target email", async () => {
    mocks.rateLimit.mockReturnValueOnce(true).mockReturnValueOnce(false);

    const first = await sendResetEmailAction(
      undefined,
      form("first@example.test"),
    );
    const second = await sendResetEmailAction(
      undefined,
      form("second@example.test"),
    );

    expect(first).toEqual({ ok: true, message: "sent" });
    expect(second).toEqual({ ok: true, message: "rateLimited" });
    expect(mocks.rateLimit).toHaveBeenNthCalledWith(
      1,
      "resetPassword",
      "203.0.113.10",
      1,
    );
    expect(mocks.rateLimit).toHaveBeenNthCalledWith(
      2,
      "resetPassword",
      "203.0.113.10",
      1,
    );
    expect(mocks.findUserByEmail).toHaveBeenCalledTimes(1);
    expect(mocks.findUserByEmail).toHaveBeenCalledWith("first@example.test");
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });
});
