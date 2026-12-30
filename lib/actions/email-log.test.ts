import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  getEmailLogById: vi.fn(),
  claimEmailLogRetry: vi.fn(),
  releaseEmailLogRetry: vi.fn(),
  logAudit: vi.fn(),
  sendEmail: vi.fn(),
  sendTestEmail: vi.fn(),
  createPortalLink: vi.fn(),
  createHouseholdPortalLink: vi.fn(),
  getOrganizationSettings: vi.fn(),
  studentFindUnique: vi.fn(),
  householdFindUnique: vi.fn(),
  classSessionFindUnique: vi.fn(),
  invoiceFindUnique: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/db/email-log", () => ({
  getEmailLogById: mocks.getEmailLogById,
  claimEmailLogRetry: mocks.claimEmailLogRetry,
  releaseEmailLogRetry: mocks.releaseEmailLogRetry,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: { RETRY_EMAIL_SEND: "RETRY_EMAIL_SEND" },
}));
vi.mock("@/lib/email/mailer", () => ({
  sendEmail: mocks.sendEmail,
  sendTestEmail: mocks.sendTestEmail,
}));
vi.mock("@/lib/db/portal", () => ({
  createPortalLink: mocks.createPortalLink,
  createHouseholdPortalLink: mocks.createHouseholdPortalLink,
}));
vi.mock("@/lib/settings", () => ({
  getOrganizationSettings: mocks.getOrganizationSettings,
}));
vi.mock("@/lib/env", () => ({
  env: { APP_URL: "https://dojo.test" },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    student: { findUnique: mocks.studentFindUnique },
    household: { findUnique: mocks.householdFindUnique },
    classSession: { findUnique: mocks.classSessionFindUnique },
    invoice: { findUnique: mocks.invoiceFindUnique },
  },
}));

const { retryEmailSendAction } = await import("./email-log");

function form(logId: string): FormData {
  const data = new FormData();
  data.set("logId", logId);
  return data;
}

function failedLog(type: string, dedupKey: string | null) {
  return {
    id: "log-1",
    type,
    sentTo: "member@example.test",
    status: "FAILED",
    errorMessage: "SMTP failed",
    sentAt: new Date("2026-12-20T00:00:00.000Z"),
    dedupKey,
    sentByName: "Staff",
  };
}

function daysFromNow(days: number): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.claimEmailLogRetry.mockResolvedValue(true);
  mocks.releaseEmailLogRetry.mockResolvedValue(undefined);
  mocks.logAudit.mockResolvedValue(undefined);
  mocks.sendEmail.mockResolvedValue({
    ok: true,
    subject: "Subject",
    notificationLogId: "log-1",
  });
  mocks.getOrganizationSettings.mockResolvedValue({
    name: "Dojo",
    defaultLocale: "en",
  });
  mocks.getEmailLogById.mockResolvedValue(
    failedLog("BIRTHDAY", "birthday:s1:2026"),
  );
});

describe("retryEmailSendAction", () => {
  it("uses the camelCase class reminder template and rebuilt tokens", async () => {
    mocks.getEmailLogById.mockResolvedValue(
      failedLog("CLASSREMINDER", "class-reminder:session-1:student-1"),
    );
    mocks.classSessionFindUnique.mockResolvedValue({
      startTime: "18:00",
      date: daysFromNow(1),
      course: { name: "Karate Basics" },
    });
    mocks.studentFindUnique.mockResolvedValue({
      firstName: "Ada",
      lastName: "Lovelace",
    });

    const result = await retryEmailSendAction(undefined, form("log-1"));

    expect(result).toEqual({ ok: true, message: "retried" });
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      "member@example.test",
      "classReminder",
      expect.objectContaining({
        studentName: "Ada Lovelace",
        className: "Karate Basics",
        appName: "Dojo",
      }),
      {
        assessmentId: "class-reminder:session-1:student-1",
        sentById: "staff-1",
        updateLogId: "log-1",
      },
    );
  });

  it("uses the camelCase payment reminder template for manual reminders", async () => {
    mocks.getEmailLogById.mockResolvedValue(
      failedLog(
        "PAYMENTREMINDER",
        "payment-manual:invoice-1:1700000000000:abc",
      ),
    );
    mocks.invoiceFindUnique.mockResolvedValue({
      number: 1042,
      dueDate: daysFromNow(-2),
      student: { firstName: "Grace", lastName: "Hopper" },
    });

    const result = await retryEmailSendAction(undefined, form("log-1"));

    expect(result).toEqual({ ok: true, message: "retried" });
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      "member@example.test",
      "paymentReminder",
      expect.objectContaining({
        studentName: "Grace Hopper",
        invoiceNumber: "1042",
      }),
      expect.objectContaining({ updateLogId: "log-1" }),
    );
  });

  it("retries a student portal link with a fresh link and recipient", async () => {
    mocks.getEmailLogById.mockResolvedValue(
      failedLog("PORTALLINK", "portal-link:student-1"),
    );
    mocks.studentFindUnique.mockResolvedValue({
      firstName: "Ada",
      lastName: "Lovelace",
    });
    mocks.createPortalLink.mockResolvedValue({
      outcome: "sent",
      recipient: "fresh@example.test",
      expiresAt: new Date(Date.now() + 30 * 86_400_000),
      url: "https://dojo.test/portal/welcome?token=fresh",
    });

    const result = await retryEmailSendAction(undefined, form("log-1"));

    expect(result).toEqual({ ok: true, message: "retried" });
    expect(mocks.createPortalLink).toHaveBeenCalledWith(
      "student-1",
      "https://dojo.test",
    );
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      "fresh@example.test",
      "portalLink",
      expect.objectContaining({
        studentName: "Ada Lovelace",
        portalUrl: "https://dojo.test/portal/welcome?token=fresh",
        appName: "Dojo",
      }),
      expect.objectContaining({ updateLogId: "log-1" }),
    );
  });

  it("retries a household portal link against the household", async () => {
    mocks.getEmailLogById.mockResolvedValue(
      failedLog("PORTALLINK", "portal-link:household:household-1"),
    );
    mocks.householdFindUnique.mockResolvedValue({ name: "Lovelace Family" });
    mocks.createHouseholdPortalLink.mockResolvedValue({
      outcome: "sent",
      recipient: "family@example.test",
      expiresAt: new Date(Date.now() + 30 * 86_400_000),
      url: "https://dojo.test/portal/welcome?token=family",
    });

    const result = await retryEmailSendAction(undefined, form("log-1"));

    expect(result).toEqual({ ok: true, message: "retried" });
    expect(mocks.createHouseholdPortalLink).toHaveBeenCalledWith(
      "household-1",
      "https://dojo.test",
    );
    expect(mocks.createPortalLink).not.toHaveBeenCalled();
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      "family@example.test",
      "portalLink",
      expect.objectContaining({
        studentName: "Lovelace Family",
        portalUrl: "https://dojo.test/portal/welcome?token=family",
        appName: "Dojo",
      }),
      expect.objectContaining({ updateLogId: "log-1" }),
    );
  });

  it("rebuilds trial follow-up days from the booked class date", async () => {
    const booked = daysFromNow(-5);
    mocks.getEmailLogById.mockResolvedValue(
      failedLog("TRIALFOLLOWUP", "trial-followup:student-1"),
    );
    mocks.studentFindUnique.mockResolvedValue({
      firstName: "Trial",
      lastName: "Prospect",
      joinedAt: daysFromNow(-100),
      trialBookedFor: new Date(
        Date.UTC(booked.getFullYear(), booked.getMonth(), booked.getDate()),
      ),
    });

    const result = await retryEmailSendAction(undefined, form("log-1"));

    expect(result).toEqual({ ok: true, message: "retried" });
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      "member@example.test",
      "trialFollowUp",
      expect.objectContaining({
        studentName: "Trial Prospect",
        trialDays: "5",
        appName: "Dojo",
      }),
      expect.objectContaining({ updateLogId: "log-1" }),
    );
  });

  it("computes trial-copy days from date-only booked keys in UTC-negative zones", async () => {
    const previous = process.env.TZ;
    process.env.TZ = "America/New_York";
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 27, 15, 0));
    try {
      mocks.getEmailLogById.mockResolvedValue(
        failedLog("TRIALFOLLOWUP", "trial-followup:student-1"),
      );
      mocks.studentFindUnique.mockResolvedValue({
        firstName: "Trial",
        lastName: "Prospect",
        joinedAt: new Date(2026, 11, 1, 12, 0),
        trialBookedFor: new Date(Date.UTC(2026, 11, 20)),
      });
      const result = await retryEmailSendAction(undefined, form("log-1"));
      expect(result).toEqual({ ok: true, message: "retried" });
      expect(mocks.sendEmail).toHaveBeenCalledWith(
        "member@example.test",
        "trialFollowUp",
        expect.objectContaining({ trialDays: "7" }),
        expect.objectContaining({ updateLogId: "log-1" }),
      );
    } finally {
      vi.useRealTimers();
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });

  it("releases the claim when a test email cannot send", async () => {
    mocks.getEmailLogById.mockResolvedValue(failedLog("TEST", null));
    mocks.sendTestEmail.mockResolvedValueOnce({ ok: false, message: "Failed" });
    const result = await retryEmailSendAction(undefined, form("log-1"));
    expect(result).toEqual({ error: "retryFailed" });
    expect(mocks.claimEmailLogRetry).toHaveBeenCalledWith({
      id: "log-1",
      sentById: "staff-1",
    });
    expect(mocks.releaseEmailLogRetry).toHaveBeenCalledWith("log-1", "Failed");
  });

  it("releases the claim when test-email setup throws", async () => {
    mocks.getEmailLogById.mockResolvedValue(failedLog("TEST", null));
    mocks.sendTestEmail.mockRejectedValueOnce(new Error("transport exploded"));
    await expect(
      retryEmailSendAction(undefined, form("log-1")),
    ).rejects.toThrow("transport exploded");
    expect(mocks.releaseEmailLogRetry).toHaveBeenCalledWith(
      "log-1",
      "retryFailed",
    );
  });

  it("releases the claim when settings loading throws after claiming", async () => {
    mocks.getOrganizationSettings.mockRejectedValueOnce(new Error("db down"));
    await expect(
      retryEmailSendAction(undefined, form("log-1")),
    ).rejects.toThrow("db down");
    expect(mocks.releaseEmailLogRetry).toHaveBeenCalledWith(
      "log-1",
      "retryFailed",
    );
  });

  it("releases the claim when sendEmail throws unexpectedly", async () => {
    mocks.sendEmail.mockRejectedValueOnce(new Error("unexpected transport"));
    await expect(
      retryEmailSendAction(undefined, form("log-1")),
    ).rejects.toThrow("unexpected transport");
    expect(mocks.releaseEmailLogRetry).toHaveBeenCalledWith(
      "log-1",
      "retryFailed",
    );
  });

  it("rejects unsupported template types before claiming the row", async () => {
    mocks.getEmailLogById.mockResolvedValue(
      failedLog("AGREEMENTREMINDER", "agreement-reminder:s1:doc:1"),
    );
    const result = await retryEmailSendAction(undefined, form("log-1"));
    expect(result).toEqual({ error: "missingRecord" });
    expect(mocks.claimEmailLogRetry).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("does not send when the atomic retry claim is already taken", async () => {
    mocks.claimEmailLogRetry.mockResolvedValueOnce(false);
    const result = await retryEmailSendAction(undefined, form("log-1"));
    expect(result).toEqual({ error: "onlyFailed" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.studentFindUnique).not.toHaveBeenCalled();
  });

  it("allows retrying a stale SENDING claim but rejects a fresh one", async () => {
    mocks.getEmailLogById.mockResolvedValue({
      ...failedLog("BIRTHDAY", "birthday:s1:2026"),
      status: "SENDING",
      errorMessage: null,
      sentAt: new Date(Date.now() - 10 * 60_000),
    });
    const stale = await retryEmailSendAction(undefined, form("log-1"));
    expect(stale).toEqual({ ok: true, message: "retried" });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);

    mocks.sendEmail.mockClear();
    mocks.getEmailLogById.mockResolvedValue({
      ...failedLog("BIRTHDAY", "birthday:s1:2026"),
      status: "SENDING",
      errorMessage: null,
      sentAt: new Date(),
    });
    const fresh = await retryEmailSendAction(undefined, form("log-1"));
    expect(fresh).toEqual({ error: "onlyFailed" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("returns missingRecord instead of throwing when the household is gone", async () => {
    mocks.getEmailLogById.mockResolvedValue(
      failedLog("PORTALLINK", "portal-link:household:missing"),
    );
    mocks.householdFindUnique.mockResolvedValue(null);

    const result = await retryEmailSendAction(undefined, form("log-1"));

    expect(result).toEqual({ error: "missingRecord" });
    expect(mocks.releaseEmailLogRetry).toHaveBeenCalledWith(
      "log-1",
      "missingRecord",
    );
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("returns missingRecord when a portal record disappears during link creation", async () => {
    mocks.getEmailLogById.mockResolvedValue(
      failedLog("PORTALLINK", "portal-link:household:household-1"),
    );
    mocks.householdFindUnique.mockResolvedValue({ name: "Lovelace Family" });
    mocks.createHouseholdPortalLink.mockRejectedValueOnce(
      new Error("Household not found."),
    );

    expect(await retryEmailSendAction(undefined, form("log-1"))).toEqual({
      error: "missingRecord",
    });

    mocks.getEmailLogById.mockResolvedValue(
      failedLog("PORTALLINK", "portal-link:student-1"),
    );
    mocks.studentFindUnique.mockResolvedValue({
      firstName: "Ada",
      lastName: "Lovelace",
    });
    mocks.createPortalLink.mockRejectedValueOnce(
      new Error("Student not found."),
    );

    expect(await retryEmailSendAction(undefined, form("log-1"))).toEqual({
      error: "missingRecord",
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
