import { beforeEach, describe, expect, it, vi } from "vitest";

import { PERMISSIONS } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  listDocuments: vi.fn(),
  sendEmail: vi.fn(),
  getEmailSettings: vi.fn(),
  getOrganizationSettings: vi.fn(),
  logAudit: vi.fn(),
  notificationLogFindMany: vi.fn(),
  studentFindMany: vi.fn(),
  claimReminderSend: vi.fn(),
  recordStudentSignature: vi.fn(),
  translate: vi.fn((key: string) => key),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => mocks.translate,
}));
vi.mock("@/lib/db/agreements", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/agreements")>();
  return {
    ...actual,
    listDocuments: mocks.listDocuments,
    recordStudentSignature: mocks.recordStudentSignature,
  };
});
vi.mock("@/lib/email/mailer", () => ({
  sendEmail: mocks.sendEmail,
}));
vi.mock("@/lib/email/reminder-claim", () => ({
  claimReminderSend: mocks.claimReminderSend,
}));
vi.mock("@/lib/settings", () => ({
  getEmailSettings: mocks.getEmailSettings,
  getOrganizationSettings: mocks.getOrganizationSettings,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    SEND_AGREEMENT_REMINDER: "SEND_AGREEMENT_REMINDER",
    RECORD_AGREEMENT: "RECORD_AGREEMENT",
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    student: { findMany: mocks.studentFindMany },
    notificationLog: { findMany: mocks.notificationLogFindMany },
  },
}));

const { sendAgreementRemindersAction, recordAgreementSignatureAction } =
  await import("./agreements");

function reminderForm(studentIds: string[]): FormData {
  const form = new FormData();
  for (const id of studentIds) form.append("studentIds", id);
  return form;
}

const documents = [
  {
    id: "doc-1",
    title: "Privacy notice",
    bodyMarkdown: "",
    enabled: true,
    version: 2,
    signatureCount: 0,
  },
];

function student(overrides: Record<string, unknown> = {}) {
  return {
    id: "student-1",
    firstName: "Ana",
    lastName: "Silva",
    email: "ana@example.test",
    guardianEmail: null,
    emailOptOut: false,
    agreements: [],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({
    id: "staff-1",
    permissions: [PERMISSIONS.STUDENTS_EDIT],
  });
  mocks.listDocuments.mockResolvedValue(documents);
  mocks.getOrganizationSettings.mockResolvedValue({ name: "My Dojo" });
  mocks.getEmailSettings.mockResolvedValue({ smtpHost: "smtp.example.test" });
  mocks.studentFindMany.mockResolvedValue([student()]);
  mocks.notificationLogFindMany.mockResolvedValue([]);
  mocks.claimReminderSend.mockResolvedValue({
    outcome: "claimed",
    logId: "claim-1",
  });
  mocks.recordStudentSignature.mockResolvedValue(undefined);
  mocks.sendEmail.mockResolvedValue({
    ok: true,
    subject: "Reminder",
    notificationLogId: "log-1",
  });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("sendAgreementRemindersAction", () => {
  it("requires students:edit", async () => {
    mocks.requirePermission.mockRejectedValue(new Error("forbidden"));
    await expect(
      sendAgreementRemindersAction(undefined, reminderForm(["student-1"])),
    ).rejects.toThrow("forbidden");
    expect(mocks.requirePermission).toHaveBeenCalledWith(
      PERMISSIONS.STUDENTS_EDIT,
    );
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("refuses to send when SMTP is not configured", async () => {
    mocks.getEmailSettings.mockResolvedValue({ smtpHost: "" });
    const result = await sendAgreementRemindersAction(
      undefined,
      reminderForm(["student-1"]),
    );
    expect(result).toEqual({ ok: false, message: "smtp" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("skips versions with a SENT log row and batches the lookup", async () => {
    mocks.notificationLogFindMany.mockResolvedValue([
      { assessmentId: "agreement-reminder:student-1:doc-1:2", status: "SENT" },
    ]);
    const result = await sendAgreementRemindersAction(
      undefined,
      reminderForm(["student-1"]),
    );
    expect(result).toEqual({
      ok: false,
      message: "alreadySent",
    });
    expect(mocks.notificationLogFindMany).toHaveBeenCalledTimes(1);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("retries after a FAILED log row rather than treating it as sent", async () => {
    mocks.notificationLogFindMany.mockResolvedValue([
      {
        assessmentId: "agreement-reminder:student-1:doc-1:2",
        status: "FAILED",
      },
    ]);
    const result = await sendAgreementRemindersAction(
      undefined,
      reminderForm(["student-1"]),
    );
    expect(result).toEqual({
      ok: true,
      message: "sent",
    });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("honours opt-outs and falls back to the guardian email", async () => {
    mocks.studentFindMany.mockResolvedValue([
      student({
        id: "opted-out",
        emailOptOut: true,
      }),
      student({
        id: "guardian-child",
        email: null,
        guardianEmail: "guardian@example.test",
      }),
    ]);
    const result = await sendAgreementRemindersAction(
      undefined,
      reminderForm(["opted-out", "guardian-child"]),
    );
    expect(result).toEqual({
      ok: true,
      message: "sent",
    });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      "guardian@example.test",
      "agreementReminder",
      {
        studentName: "Ana Silva",
        documentTitle: "Privacy notice",
        appName: "My Dojo",
      },
      {
        assessmentId: "agreement-reminder:guardian-child:doc-1:2",
        sentById: "staff-1",
        updateLogId: "claim-1",
      },
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "SEND_AGREEMENT_REMINDER",
      "Compliance",
      undefined,
      {
        studentIds: ["opted-out", "guardian-child"],
        sent: 1,
        failed: 0,
        skippedDuplicate: 0,
        skippedOptOut: 1,
        skippedNoRecipient: 0,
        operational: "agreementReminders",
      },
    );
  });

  it("reports failures and audits the counts", async () => {
    mocks.sendEmail.mockResolvedValue({
      ok: false,
      subject: "Reminder",
      notificationLogId: "log-1",
    });
    const result = await sendAgreementRemindersAction(
      undefined,
      reminderForm(["student-1"]),
    );
    expect(result).toEqual({
      ok: false,
      message: "failed",
    });
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "SEND_AGREEMENT_REMINDER",
      "Compliance",
      undefined,
      expect.objectContaining({ sent: 0, failed: 1 }),
    );
  });

  it("skips a candidate whose concurrent claim is already in flight", async () => {
    mocks.claimReminderSend.mockResolvedValue({ outcome: "in_flight" });
    const result = await sendAgreementRemindersAction(
      undefined,
      reminderForm(["student-1"]),
    );
    expect(result).toEqual({ ok: false, message: "alreadySent" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});

describe("recordAgreementSignatureAction", () => {
  function signatureForm(fields: Record<string, string>): FormData {
    const form = new FormData();
    form.set("studentId", "student-1");
    form.set("documentId", "doc-1");
    form.set("signedByName", "Ana Silva");
    form.set("signedAt", "2026-01-15");
    for (const [key, value] of Object.entries(fields)) {
      form.set(key, value);
    }
    return form;
  }

  it("rejects invalid/rolled-over dates and future dates server-side", async () => {
    for (const signedAt of ["2026-02-31", "not-a-date", "2099-01-01"]) {
      const result = await recordAgreementSignatureAction(
        undefined,
        signatureForm({ signedAt }),
      );
      expect(result).toEqual({ ok: false, message: "invalidDate" });
    }
    expect(mocks.recordStudentSignature).not.toHaveBeenCalled();
  });

  it("rejects an over-long signer name before writing", async () => {
    const result = await recordAgreementSignatureAction(
      undefined,
      signatureForm({ signedByName: "x".repeat(121) }),
    );
    expect(result).toEqual({ ok: false, message: "whoTooLong" });
    expect(mocks.recordStudentSignature).not.toHaveBeenCalled();
  });

  it("records a valid past date and reports a stale document missing", async () => {
    const result = await recordAgreementSignatureAction(
      undefined,
      signatureForm({ signedAt: "2026-01-15" }),
    );
    expect(result).toEqual({ ok: true, message: "recorded" });
    expect(mocks.recordStudentSignature).toHaveBeenCalledWith(
      expect.objectContaining({
        studentId: "student-1",
        documentId: "doc-1",
        signedByName: "Ana Silva",
      }),
    );

    mocks.recordStudentSignature.mockRejectedValueOnce(
      new Error("Document not found."),
    );
    const missing = await recordAgreementSignatureAction(
      undefined,
      signatureForm({ signedAt: "2026-01-15" }),
    );
    expect(missing).toEqual({ ok: false, message: "missing" });
  });
});
