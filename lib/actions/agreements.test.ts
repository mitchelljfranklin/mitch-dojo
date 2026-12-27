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
  };
});
vi.mock("@/lib/email/mailer", () => ({
  sendEmail: mocks.sendEmail,
}));
vi.mock("@/lib/settings", () => ({
  getEmailSettings: mocks.getEmailSettings,
  getOrganizationSettings: mocks.getOrganizationSettings,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: { SEND_AGREEMENT_REMINDER: "SEND_AGREEMENT_REMINDER" },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    student: { findMany: mocks.studentFindMany },
    notificationLog: { findMany: mocks.notificationLogFindMany },
  },
}));

const { sendAgreementRemindersAction } = await import("./agreements");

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
});
