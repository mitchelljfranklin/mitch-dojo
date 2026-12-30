import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  redirect: vi.fn(),
  signOut: vi.fn(),
  isLearningEnabled: vi.fn(async () => true),
}));

vi.mock("next/headers", () => ({
  cookies: mocks.cookies,
  headers: vi.fn(),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next-intl/server", () => ({ getTranslations: vi.fn() }));
vi.mock("next-auth", () => ({ AuthError: class AuthError extends Error {} }));
vi.mock("@/lib/learner-auth", () => ({
  signIn: vi.fn(),
  signOut: mocks.signOut,
  getLearnerSession: vi.fn(),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: vi.fn() }));
vi.mock("@/lib/settings", () => ({
  getSsoSettings: vi.fn(),
  isLearningEnabled: mocks.isLearningEnabled,
}));
vi.mock("@/lib/db/audit", () => ({
  logSystemAudit: vi.fn(),
  AUDIT_ACTIONS: {},
}));
vi.mock("@/lib/db/learners", () => ({
  acceptLearnerInvite: vi.fn(),
  createLearnerMagicToken: vi.fn(),
  createLearnerResetToken: vi.fn(),
  consumeLearnerResetToken: vi.fn(),
  findLearnerAccountByEmail: vi.fn(),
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
  sendLearnerMagicLinkEmail: vi.fn(),
  sendLearnerPasswordResetEmail: vi.fn(),
}));

const { learnerSignOutAction } = await import("./learner-auth");
const { portalSignOutAction } = await import("../../app/portal/sign-out");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.signOut.mockResolvedValue(undefined);
  mocks.isLearningEnabled.mockResolvedValue(true);
});

describe("sign-out actions clear the learner resume cookie", () => {
  it("clears it on learner sign-out and redirects to the next learn route", async () => {
    const set = vi.fn();
    const remove = vi.fn();
    mocks.cookies.mockResolvedValue({ set, delete: remove });
    const next = new FormData();
    next.set("next", "/learn/white-belt");
    await learnerSignOutAction(next);
    expect(set).toHaveBeenCalledWith("learning_last_page", "", {
      path: "/learn",
      maxAge: 0,
    });
    expect(remove).toHaveBeenCalledWith("portal_token");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/learn/login?next=%2Flearn%2Fwhite-belt",
    );
  });

  it("redirects to the standalone portal sign-in when learning content is off", async () => {
    mocks.isLearningEnabled.mockResolvedValue(false);
    mocks.cookies.mockResolvedValue({ set: vi.fn(), delete: vi.fn() });
    const next = new FormData();
    next.set("next", "/learn/account");
    await learnerSignOutAction(next);
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/portal/sign-in?next=%2Flearn%2Faccount",
    );
  });

  it("clears it on member portal sign-out and redirects to /portal", async () => {
    const set = vi.fn();
    const remove = vi.fn();
    mocks.cookies.mockResolvedValue({ set, delete: remove });
    await portalSignOutAction();
    expect(remove).toHaveBeenCalledWith("portal_token");
    expect(set).toHaveBeenCalledWith("learning_last_page", "", {
      path: "/learn",
      maxAge: 0,
    });
    expect(mocks.redirect).toHaveBeenCalledWith("/portal");
  });
});
