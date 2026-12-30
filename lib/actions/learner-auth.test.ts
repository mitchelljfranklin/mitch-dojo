import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  getSsoSettings: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  getClientIp: vi.fn(() => "127.0.0.1"),
  rateLimit: vi.fn(() => true),
  findLearnerAccountByEmail: vi.fn(),
  createLearnerMagicToken: vi.fn(),
  sendLearnerMagicLinkEmail: vi.fn(),
  deleteCookie: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ delete: mocks.deleteCookie })),
  headers: vi.fn(async () => new Headers()),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("next-auth", () => ({ AuthError: class AuthError extends Error {} }));
vi.mock("@/lib/learner-auth", () => ({
  signIn: mocks.signIn,
  signOut: vi.fn(),
  getLearnerSession: vi.fn(),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: mocks.getClientIp }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/settings", () => ({
  getSsoSettings: mocks.getSsoSettings,
  isLearningEnabled: vi.fn(async () => true),
}));
vi.mock("@/lib/db/audit", () => ({
  logSystemAudit: vi.fn(),
  AUDIT_ACTIONS: {},
}));
vi.mock("@/lib/db/learners", () => ({
  acceptLearnerInvite: vi.fn(),
  createLearnerMagicToken: mocks.createLearnerMagicToken,
  createLearnerResetToken: vi.fn(),
  consumeLearnerResetToken: vi.fn(),
  findLearnerAccountByEmail: mocks.findLearnerAccountByEmail,
  findLearnerInviteByToken: vi.fn(),
  createLearnerAccount: vi.fn(),
  getLearnerAccountById: vi.fn(),
  setLearnerPassword: vi.fn(),
  verifyLearnerCredentials: vi.fn(),
  LEARNER_PASSWORD_MIN_LENGTH: 12,
  LEARNER_INVITE_TTL_DAYS: 14,
  LEARNER_MAGIC_LINK_TTL_MINUTES: 15,
  LEARNER_PASSWORD_RESET_TTL_MINUTES: 60,
}));
vi.mock("@/lib/email/learner", () => ({
  sendLearnerMagicLinkEmail: mocks.sendLearnerMagicLinkEmail,
  sendLearnerPasswordResetEmail: vi.fn(),
}));

const { learnerSsoSignInAction, requestLearnerMagicLinkAction } =
  await import("./learner-auth");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rateLimit.mockReturnValue(true);
  mocks.getClientIp.mockReturnValue("127.0.0.1");
});

describe("learnerSsoSignInAction", () => {
  it("ignores a provider without a stored client secret", async () => {
    mocks.getSsoSettings.mockResolvedValue({
      entraIdEnabled: true,
      entraIdClientId: "entra-id",
      entraIdSecretConfigured: false,
      googleEnabled: true,
      googleClientId: "google-id",
      googleSecretConfigured: true,
      oidcEnabled: false,
      oidcIssuer: "",
      oidcClientId: "",
      oidcSecretConfigured: false,
    });

    const entra = new FormData();
    entra.set("provider", "microsoft-entra-id");
    await learnerSsoSignInAction(entra);
    expect(mocks.signIn).not.toHaveBeenCalled();

    const google = new FormData();
    google.set("provider", "google");
    google.set("next", "/portal");
    await learnerSsoSignInAction(google);
    expect(mocks.deleteCookie).toHaveBeenCalledWith("portal_token");
    expect(mocks.signIn).toHaveBeenCalledWith("google", {
      redirectTo: "/portal",
    });
  });

  it("does not redirect back to the learner login screen after sign-in", async () => {
    mocks.getSsoSettings.mockResolvedValue({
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
    });
    const google = new FormData();
    google.set("provider", "google");
    google.set("next", "/learn/login?error=magic");
    await learnerSsoSignInAction(google);
    expect(mocks.signIn).toHaveBeenCalledWith("google", {
      redirectTo: "/learn",
    });
  });
});

describe("requestLearnerMagicLinkAction", () => {
  it("forwards a safe portal return path into the magic-link email", async () => {
    mocks.findLearnerAccountByEmail.mockResolvedValue({
      id: "account-1",
      email: "member@example.test",
      disabled: false,
    });
    mocks.createLearnerMagicToken.mockResolvedValue({
      rawToken: "magic-token",
    });

    const data = new FormData();
    data.set("email", "member@example.test");
    data.set("next", "/portal?tab=billing");

    await requestLearnerMagicLinkAction(undefined, data);

    expect(mocks.sendLearnerMagicLinkEmail).toHaveBeenCalledWith({
      to: "member@example.test",
      rawToken: "magic-token",
      minutes: 15,
      next: "/portal?tab=billing",
    });
  });

  it("drops a self-referential login return path from the magic-link email", async () => {
    mocks.findLearnerAccountByEmail.mockResolvedValue({
      id: "account-1",
      email: "member@example.test",
      disabled: false,
    });
    mocks.createLearnerMagicToken.mockResolvedValue({
      rawToken: "magic-token",
    });

    const data = new FormData();
    data.set("email", "member@example.test");
    data.set("next", "/learn/login");

    await requestLearnerMagicLinkAction(undefined, data);

    expect(mocks.sendLearnerMagicLinkEmail).toHaveBeenCalledWith({
      to: "member@example.test",
      rawToken: "magic-token",
      minutes: 15,
      next: undefined,
    });
  });
});
