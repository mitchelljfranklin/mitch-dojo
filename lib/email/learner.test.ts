import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendSystemEmail: vi.fn(
    async (
      _to: string,
      _type: string,
      _subject: string,
      _body: string,
      _options?: unknown,
    ) => ({
      ok: true,
      subject: "sent",
      notificationLogId: "log-1",
    }),
  ),
}));

vi.mock("@/lib/email/mailer", () => ({
  sendSystemEmail: mocks.sendSystemEmail,
}));

vi.mock("@/lib/settings", () => ({
  getOrganizationSettings: async () => ({
    name: "Northside Dojo",
    defaultLocale: "en",
  }),
}));

import {
  sendLearnerInviteEmail,
  sendLearnerMagicLinkEmail,
  sendLearnerPasswordResetEmail,
} from "./learner";

describe("learner emails", () => {
  beforeEach(() => {
    mocks.sendSystemEmail.mockClear();
  });

  it("builds the invite email with the invite URL and expiry", async () => {
    await sendLearnerInviteEmail({
      to: "guardian@example.com",
      rawToken: "invite-token",
      expiresAt: new Date(Date.now() + 14 * 86_400_000),
      recipientName: "Sam Lee",
      scopeLabel: "Sam Lee",
    });

    expect(mocks.sendSystemEmail).toHaveBeenCalledTimes(1);
    const [to, type, subject, body] = mocks.sendSystemEmail.mock.calls[0]!;
    expect(to).toBe("guardian@example.com");
    expect(type).toBe("LEARNER_INVITE");
    expect(subject).toContain("Northside Dojo");
    expect(body).toContain("/learn/invite/invite-token");
    expect(body).toContain("14 days");
    expect(body).toContain("Sam Lee");
  });

  it("builds the magic-link and password-reset emails", async () => {
    await sendLearnerMagicLinkEmail({
      to: "student@example.com",
      rawToken: "magic-token",
      minutes: 15,
    });
    await sendLearnerPasswordResetEmail({
      to: "student@example.com",
      rawToken: "reset-token",
      minutes: 60,
    });

    const magic = mocks.sendSystemEmail.mock.calls[0]!;
    expect(magic[1]).toBe("LEARNER_MAGIC_LINK");
    expect(magic[3]).toContain("/learn/auth/magic?token=magic-token");
    expect(magic[3]).toContain("15 minutes");

    const reset = mocks.sendSystemEmail.mock.calls[1]!;
    expect(reset[1]).toBe("LEARNER_PASSWORD_RESET");
    expect(reset[3]).toContain("/learn/auth/reset/reset-token");
    expect(reset[3]).toContain("60 minutes");
  });

  it("carries the portal sign-in return path in magic-link emails", async () => {
    await sendLearnerMagicLinkEmail({
      to: "member@example.com",
      rawToken: "magic-token",
      minutes: 15,
      next: "/portal",
    });
    const magic = mocks.sendSystemEmail.mock.calls[0]!;
    expect(magic[3]).toContain(
      "/learn/auth/magic?token=magic-token&next=%2Fportal",
    );
  });
});
