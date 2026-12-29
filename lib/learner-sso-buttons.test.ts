import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSsoSettings: vi.fn(),
}));

vi.mock("@/lib/settings", () => ({
  getSsoSettings: mocks.getSsoSettings,
}));

const { getLearnerSsoButtons } = await import("./learner-sso-buttons");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getLearnerSsoButtons", () => {
  it("returns only fully configured enabled providers", async () => {
    mocks.getSsoSettings.mockResolvedValue({
      entraIdEnabled: true,
      entraIdClientId: "entra-id",
      entraIdSecretConfigured: true,
      googleEnabled: true,
      googleClientId: "google-id",
      googleSecretConfigured: false,
      oidcEnabled: true,
      oidcIssuer: "https://idp.example.test",
      oidcClientId: "oidc-id",
      oidcSecretConfigured: true,
      oidcName: "Okta",
    });

    await expect(getLearnerSsoButtons()).resolves.toEqual([
      { id: "microsoft-entra-id", label: "Microsoft" },
      { id: "oidc", label: "Okta" },
    ]);
  });

  it("falls back to SSO when the custom provider has no name", async () => {
    mocks.getSsoSettings.mockResolvedValue({
      entraIdEnabled: false,
      entraIdClientId: "",
      entraIdSecretConfigured: false,
      googleEnabled: false,
      googleClientId: "",
      googleSecretConfigured: false,
      oidcEnabled: true,
      oidcIssuer: "https://idp.example.test",
      oidcClientId: "oidc-id",
      oidcSecretConfigured: true,
      oidcName: "",
    });
    await expect(getLearnerSsoButtons()).resolves.toEqual([
      { id: "oidc", label: "SSO" },
    ]);
  });
});
