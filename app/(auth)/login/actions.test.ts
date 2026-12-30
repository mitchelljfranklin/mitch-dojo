import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  getSsoSettings: vi.fn(),
  getOperationsSettings: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));
vi.mock("next-auth", () => ({
  AuthError: class AuthError extends Error {},
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/auth", () => ({ signIn: mocks.signIn }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: () => "127.0.0.1" }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: () => true }));
vi.mock("@/lib/settings", () => ({
  getSsoSettings: mocks.getSsoSettings,
  getOperationsSettings: mocks.getOperationsSettings,
}));

const { ssoSignInAction } = await import("./actions");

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
  vi.clearAllMocks();
  mocks.getOperationsSettings.mockResolvedValue({ loginRateLimitPerMin: 10 });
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
