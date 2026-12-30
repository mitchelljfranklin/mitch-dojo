import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockAuthError extends Error {
    code?: string;
  }
  return {
    signIn: vi.fn(),
    getSsoSettings: vi.fn(),
    getOperationsSettings: vi.fn(),
    rateLimit: vi.fn(() => true),
    MockAuthError,
  };
});

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));
vi.mock("next-auth", () => ({
  AuthError: mocks.MockAuthError,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/auth", () => ({ signIn: mocks.signIn }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: () => "127.0.0.1" }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/settings", () => ({
  getSsoSettings: mocks.getSsoSettings,
  getOperationsSettings: mocks.getOperationsSettings,
}));

const { authenticate, ssoSignInAction } = await import("./actions");

function settings(overrides: Record<string, unknown> = {}) {
  return {
    entraIdEnabled: false,
    entraIdClientId: "",
    entraIdSecretConfigured: false,
    googleEnabled: true,
    googleClientId: "google-id",
    googleSecretConfigured: true,
    oidcEnabled: false,
    oidcIssuer: "",
    oidcClientId: "",
    oidcSecretConfigured: false,
    oidcName: "",
    ...overrides,
  };
}

function form(provider: string): FormData {
  const data = new FormData();
  data.set("provider", provider);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.signIn.mockResolvedValue(undefined);
  mocks.rateLimit.mockReturnValue(true);
  mocks.getOperationsSettings.mockResolvedValue({ loginRateLimitPerMin: 10 });
});

describe("authenticate", () => {
  it("leaves the login rate-limit check to the credentials authorize callback", async () => {
    mocks.signIn.mockResolvedValue(undefined);
    const data = new FormData();
    data.set("email", "staff@example.test");
    data.set("password", "password-123456");

    await authenticate(undefined, data);

    expect(mocks.signIn).toHaveBeenCalledWith("credentials", {
      email: "staff@example.test",
      password: "password-123456",
      redirectTo: "/dashboard",
    });
    expect(mocks.rateLimit).not.toHaveBeenCalled();
  });

  it("maps the authorize rate-limit rejection to the tooMany message", async () => {
    const error = new mocks.MockAuthError("rate limited");
    error.code = "rate_limited";
    mocks.signIn.mockRejectedValue(error);
    const data = new FormData();
    data.set("email", "staff@example.test");
    data.set("password", "password-123456");

    await expect(authenticate(undefined, data)).resolves.toEqual({
      error: "tooMany",
    });
  });

  it("maps other Auth.js credential rejections to invalid", async () => {
    mocks.signIn.mockRejectedValue(new mocks.MockAuthError("invalid"));
    const data = new FormData();
    data.set("email", "staff@example.test");
    data.set("password", "wrong-password");

    await expect(authenticate(undefined, data)).resolves.toEqual({
      error: "invalid",
    });
  });
});

describe("ssoSignInAction", () => {
  it("ignores a provider whose stored secret is not configured", async () => {
    mocks.getSsoSettings.mockResolvedValue(
      settings({ googleSecretConfigured: false }),
    );

    await ssoSignInAction(form("google"));

    expect(mocks.signIn).not.toHaveBeenCalled();
  });

  it("starts sign-in for a fully configured provider", async () => {
    mocks.getSsoSettings.mockResolvedValue(settings());

    await ssoSignInAction(form("google"));

    expect(mocks.signIn).toHaveBeenCalledWith("google", {
      redirectTo: "/dashboard",
    });
  });
});
