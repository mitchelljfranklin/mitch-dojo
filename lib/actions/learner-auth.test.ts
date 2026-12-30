import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  getSsoSettings: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  getClientIp: vi.fn(() => "127.0.0.1"),
  rateLimit: vi.fn(() => true),
  findLearnerAccountByEmail: vi.fn(),
  findLearnerInviteByToken: vi.fn(),
  acceptLearnerInviteWithNewAccount: vi.fn(),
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
  logSystemAudit: vi.fn(async () => undefined),
  AUDIT_ACTIONS: { ACCEPT_LEARNER_INVITE: "ACCEPT_LEARNER_INVITE" },
}));
vi.mock("@/lib/db/learners", () => ({
  acceptLearnerInvite: vi.fn(),
  acceptLearnerInviteWithNewAccount: mocks.acceptLearnerInviteWithNewAccount,
  createLearnerMagicToken: mocks.createLearnerMagicToken,
  createLearnerResetToken: vi.fn(),
  consumeLearnerResetToken: vi.fn(),
  findLearnerAccountByEmail: mocks.findLearnerAccountByEmail,
  findLearnerInviteByToken: mocks.findLearnerInviteByToken,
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

const {
  acceptLearnerInviteAction,
  learnerSsoSignInAction,
  requestLearnerMagicLinkAction,
} = await import("./learner-auth");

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

describe("acceptLearnerInviteAction atomicity", () => {
  function inviteForm() {
    const data = new FormData();
    data.set("token", "invite-token-1234567890");
    data.set("name", "New Member");
    data.set("password", "correct-horse-battery");
    data.set("confirmPassword", "correct-horse-battery");
    return data;
  }

  it("creates the account and accepts the invite through one atomic call", async () => {
    mocks.findLearnerInviteByToken.mockResolvedValue({
      id: "invite-1",
      email: "member@example.test",
      name: "Member",
      expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: null,
      studentId: "student-1",
      householdId: null,
    });
    mocks.findLearnerAccountByEmail.mockResolvedValue(null);
    mocks.acceptLearnerInviteWithNewAccount.mockResolvedValue({
      outcome: "accepted",
      account: {
        id: "account-1",
        email: "member@example.test",
        name: "New Member",
        passwordHash: "hash",
        disabled: false,
        sessionVersion: 0,
        lastLoginAt: null,
      },
    });
    mocks.signIn.mockResolvedValue(undefined);

    await acceptLearnerInviteAction(undefined, inviteForm());

    expect(mocks.acceptLearnerInviteWithNewAccount).toHaveBeenCalledWith({
      rawToken: "invite-token-1234567890",
      name: "New Member",
      password: "correct-horse-battery",
    });
    expect(mocks.signIn).toHaveBeenCalledWith("credentials", {
      email: "member@example.test",
      password: "correct-horse-battery",
      redirectTo: "/learn",
    });
  });

  it("returns expired/accountExists without signing in when atomic acceptance fails", async () => {
    mocks.findLearnerInviteByToken.mockResolvedValue({
      id: "invite-1",
      email: "member@example.test",
      name: "Member",
      expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: null,
      studentId: "student-1",
      householdId: null,
    });
    mocks.findLearnerAccountByEmail.mockResolvedValue(null);
    mocks.acceptLearnerInviteWithNewAccount.mockResolvedValueOnce({
      outcome: "expired",
    });
    expect(await acceptLearnerInviteAction(undefined, inviteForm())).toEqual({
      error: "expired",
    });
    mocks.acceptLearnerInviteWithNewAccount.mockResolvedValueOnce({
      outcome: "account_exists",
    });
    expect(await acceptLearnerInviteAction(undefined, inviteForm())).toEqual({
      error: "accountExists",
    });
    expect(mocks.signIn).not.toHaveBeenCalled();
  });
});
