import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  hasPermission: vi.fn((_permissions: string[], _key: string) => true),
  redirect: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  getLearnerInviteTarget: vi.fn(),
  createLearnerInvite: vi.fn(),
  deleteLearnerAccount: vi.fn(),
  revokeLearnerInvite: vi.fn(),
  sendLearnerInviteEmail: vi.fn(),
  buildLearnerInviteUrl: vi.fn(
    (token: string) => `http://localhost:3000/learn/invite/${token}`,
  ),
  getEmailSettings: vi.fn(),
  logAudit: vi.fn(),
  prisma: {
    learnerAccount: { updateMany: vi.fn(), findUnique: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/permissions", () => ({
  PERMISSIONS: {
    LEARNING_INVITE: "learning:invite",
    LEARNING_MANAGE: "learning:manage",
    STUDENTS_VIEW: "students:view",
  },
  hasPermission: mocks.hasPermission,
}));
vi.mock("@/lib/settings/email-status", () => ({
  isSmtpConfigured: (host: string) => host.trim().length > 0,
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/db/learners", () => ({
  getLearnerInviteTarget: mocks.getLearnerInviteTarget,
  createLearnerInvite: mocks.createLearnerInvite,
  deleteLearnerAccount: mocks.deleteLearnerAccount,
  revokeLearnerInvite: mocks.revokeLearnerInvite,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    SEND_LEARNER_INVITE: "SEND_LEARNER_INVITE",
    DISABLE_LEARNER_ACCOUNT: "DISABLE_LEARNER_ACCOUNT",
    ENABLE_LEARNER_ACCOUNT: "ENABLE_LEARNER_ACCOUNT",
    DELETE_LEARNER_ACCOUNT: "DELETE_LEARNER_ACCOUNT",
    REVOKE_LEARNER_INVITE: "REVOKE_LEARNER_INVITE",
  },
}));
vi.mock("@/lib/email/learner", () => ({
  buildLearnerInviteUrl: mocks.buildLearnerInviteUrl,
  sendLearnerInviteEmail: mocks.sendLearnerInviteEmail,
}));
vi.mock("@/lib/settings", () => ({
  getEmailSettings: mocks.getEmailSettings,
}));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));

const {
  loadLearnerInviteTargetAction,
  revokeLearnerInviteAction,
  sendLearnerInviteAction,
} = await import("./learners");

const TARGET = {
  scope: "student" as const,
  scopeLabel: "Maya Patel",
  recipients: [
    {
      value: "guardian",
      kind: "guardian" as const,
      email: "parent@example.test",
      name: "Parent Patel",
    },
    {
      value: "student",
      kind: "student" as const,
      email: "maya@example.test",
      name: "Maya Patel",
    },
  ],
};

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({
    id: "staff-1",
    permissions: ["learning:invite", "students:view"],
  });
  mocks.hasPermission.mockImplementation((permissions: string[], key: string) =>
    permissions.includes(key),
  );
  mocks.getLearnerInviteTarget.mockResolvedValue(TARGET);
  mocks.getEmailSettings.mockResolvedValue({ smtpHost: "smtp.example.test" });
  mocks.createLearnerInvite.mockResolvedValue({
    rawToken: "raw-token",
    expiresAt: new Date("2026-01-15T00:00:00.000Z"),
    inviteId: "invite-1",
  });
  mocks.sendLearnerInviteEmail.mockResolvedValue({
    ok: true,
    subject: "Invite",
    notificationLogId: "log-1",
  });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("loadLearnerInviteTargetAction", () => {
  it("redirects users without students:view away from invite actions", async () => {
    mocks.requirePermission.mockResolvedValue({
      id: "staff-1",
      permissions: ["learning:invite"],
    });
    mocks.redirect.mockImplementationOnce(() => {
      throw new Error("NEXT_REDIRECT");
    });
    await expect(loadLearnerInviteTargetAction("stu1", null)).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(mocks.redirect).toHaveBeenCalledWith("/dashboard");
    expect(mocks.getLearnerInviteTarget).not.toHaveBeenCalled();
  });

  it("rejects missing or ambiguous scope before loading data", async () => {
    expect(await loadLearnerInviteTargetAction(null, null)).toEqual({
      error: "missingScope",
    });
    expect(await loadLearnerInviteTargetAction("stu1", "hh1")).toEqual({
      error: "missingScope",
    });
    expect(mocks.getLearnerInviteTarget).not.toHaveBeenCalled();
  });

  it("returns recipient choices and SMTP availability", async () => {
    mocks.getEmailSettings.mockResolvedValue({ smtpHost: "" });
    await expect(loadLearnerInviteTargetAction("stu1", null)).resolves.toEqual({
      ok: true,
      target: TARGET,
      smtpConfigured: false,
    });
    expect(mocks.getLearnerInviteTarget).toHaveBeenCalledWith({
      studentId: "stu1",
      householdId: undefined,
    });
  });

  it("returns a no-recipient error when the record has no usable email", async () => {
    mocks.getLearnerInviteTarget.mockResolvedValue(null);
    await expect(loadLearnerInviteTargetAction(null, "hh1")).resolves.toEqual({
      error: "noRecipient",
    });
  });
});

describe("revokeLearnerInviteAction", () => {
  it("snapshots the invite email in the audit log", async () => {
    mocks.revokeLearnerInvite.mockResolvedValue({
      email: "revoked@example.test",
    });
    await expect(
      revokeLearnerInviteAction(undefined, form({ inviteId: "invite-1" })),
    ).resolves.toEqual({ ok: true, message: "revoked" });
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "REVOKE_LEARNER_INVITE",
      "LearnerInvite",
      "invite-1",
      { email: "revoked@example.test" },
    );
  });
});

describe("sendLearnerInviteAction", () => {
  it("sends to the selected recipient and returns the invite link", async () => {
    const result = await sendLearnerInviteAction(
      undefined,
      form({ studentId: "stu1", recipientKey: "student" }),
    );
    expect(result).toMatchObject({
      ok: true,
      emailed: true,
      message: "sent",
      email: "maya@example.test",
      inviteUrl: "http://localhost:3000/learn/invite/raw-token",
      expiresAt: "2026-01-15T00:00:00.000Z",
    });
    expect(mocks.createLearnerInvite).toHaveBeenCalledWith({
      email: "maya@example.test",
      name: "Maya Patel",
      studentId: "stu1",
      householdId: null,
      createdById: "staff-1",
    });
    expect(mocks.sendLearnerInviteEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "maya@example.test",
        rawToken: "raw-token",
        recipientName: "Maya Patel",
        scopeLabel: "Maya Patel",
      }),
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "SEND_LEARNER_INVITE",
      "Student",
      "stu1",
      { email: "maya@example.test", emailed: true, emailFailed: false },
    );
  });

  it("falls back to the allowlisted default recipient for missing or foreign keys", async () => {
    await sendLearnerInviteAction(undefined, form({ studentId: "stu1" }));
    expect(mocks.createLearnerInvite).toHaveBeenCalledWith(
      expect.objectContaining({ email: "parent@example.test" }),
    );
    mocks.createLearnerInvite.mockClear();
    await sendLearnerInviteAction(
      undefined,
      form({ studentId: "stu1", recipientKey: "attacker@example.test" }),
    );
    expect(mocks.createLearnerInvite).toHaveBeenCalledWith(
      expect.objectContaining({ email: "parent@example.test" }),
    );
  });

  it("treats whitespace-only SMTP host as not configured", async () => {
    mocks.getEmailSettings.mockResolvedValue({ smtpHost: "   " });
    const result = await sendLearnerInviteAction(
      undefined,
      form({ studentId: "stu1" }),
    );
    expect(result).toMatchObject({
      ok: true,
      emailed: false,
      message: "linkCreated",
    });
    expect(mocks.sendLearnerInviteEmail).not.toHaveBeenCalled();
  });

  it("creates a copyable invite without attempting email when SMTP is not configured", async () => {
    mocks.getEmailSettings.mockResolvedValue({ smtpHost: "" });
    const result = await sendLearnerInviteAction(
      undefined,
      form({ studentId: "stu1" }),
    );
    expect(result).toMatchObject({
      ok: true,
      emailed: false,
      message: "linkCreated",
      inviteUrl: "http://localhost:3000/learn/invite/raw-token",
    });
    expect(mocks.sendLearnerInviteEmail).not.toHaveBeenCalled();
  });

  it("keeps the invite and returns its link when email delivery fails", async () => {
    mocks.sendLearnerInviteEmail.mockResolvedValue({
      ok: false,
      subject: "Invite",
      notificationLogId: "log-1",
    });
    const result = await sendLearnerInviteAction(
      undefined,
      form({ studentId: "stu1" }),
    );
    expect(result).toMatchObject({
      ok: true,
      emailed: false,
      message: "emailFailed",
      inviteUrl: "http://localhost:3000/learn/invite/raw-token",
    });
    expect(mocks.createLearnerInvite).toHaveBeenCalledOnce();
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "SEND_LEARNER_INVITE",
      "Student",
      "stu1",
      { email: "parent@example.test", emailed: false, emailFailed: true },
    );
  });

  it("keeps the invite and returns its link when sending throws", async () => {
    mocks.sendLearnerInviteEmail.mockRejectedValue(new Error("SMTP down"));
    const result = await sendLearnerInviteAction(
      undefined,
      form({ studentId: "stu1" }),
    );
    expect(result).toMatchObject({
      ok: true,
      emailed: false,
      message: "emailFailed",
    });
  });

  it("rejects ambiguous scope before touching the database", async () => {
    expect(
      await sendLearnerInviteAction(
        undefined,
        form({ studentId: "", householdId: "" }),
      ),
    ).toEqual({ error: "missingScope" });
    expect(mocks.getLearnerInviteTarget).not.toHaveBeenCalled();
  });
});
