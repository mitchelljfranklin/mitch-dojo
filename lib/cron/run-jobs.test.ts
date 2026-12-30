import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuditRetention: vi.fn(),
  getEmailLogRetention: vi.fn(),
  getMembershipsSettings: vi.fn(),
  storageList: vi.fn(),
  findOrphanFileKeys: vi.fn(),
  ensureUpcomingSessions: vi.fn(),
  generateDueInvoices: vi.fn(),
  resumeDueEnrollments: vi.fn(),
  runReminderJobs: vi.fn(),
  processCampaigns: vi.fn(),
  appSettingFindUnique: vi.fn(),
  appSettingUpsert: vi.fn(),
  prismaDeleteMany: vi.fn(),
  prismaFindMany: vi.fn(),
}));

vi.mock("@/lib/settings", () => ({
  getAuditRetention: mocks.getAuditRetention,
  getEmailLogRetention: mocks.getEmailLogRetention,
  getMembershipsSettings: mocks.getMembershipsSettings,
}));
vi.mock("@/lib/storage", () => ({
  storage: { list: mocks.storageList },
}));
vi.mock("@/lib/storage/orphan-sweep", () => ({
  findOrphanFileKeys: mocks.findOrphanFileKeys,
}));
vi.mock("@/lib/db/sessions", () => ({
  ensureUpcomingSessions: mocks.ensureUpcomingSessions,
}));
vi.mock("@/lib/db/memberships", () => ({
  generateDueInvoices: mocks.generateDueInvoices,
  resumeDueEnrollments: mocks.resumeDueEnrollments,
}));
vi.mock("@/lib/db/campaigns", () => ({
  processCampaigns: mocks.processCampaigns,
}));
vi.mock("@/lib/cron/reminders", () => ({
  runReminderJobs: mocks.runReminderJobs,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    auditLog: { deleteMany: mocks.prismaDeleteMany },
    passwordResetToken: { deleteMany: mocks.prismaDeleteMany },
    portalToken: { deleteMany: mocks.prismaDeleteMany },
    learnerInvite: { deleteMany: mocks.prismaDeleteMany },
    learnerSignInToken: { deleteMany: mocks.prismaDeleteMany },
    learnerPasswordResetToken: { deleteMany: mocks.prismaDeleteMany },
    notificationLog: { deleteMany: mocks.prismaDeleteMany },
    appSetting: {
      findUnique: mocks.appSettingFindUnique,
      upsert: mocks.appSettingUpsert,
    },
    student: { findMany: mocks.prismaFindMany },
    attachment: { findMany: mocks.prismaFindMany },
    trainerVerification: { findMany: mocks.prismaFindMany },
    learningAsset: { findMany: mocks.prismaFindMany },
  },
}));

const { runScheduledJobs } = await import("./run-jobs");

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getAuditRetention.mockResolvedValue(0);
  mocks.getEmailLogRetention.mockResolvedValue(0);
  mocks.getMembershipsSettings.mockResolvedValue({
    autoGenerateInvoices: false,
    invoiceDueDays: 14,
  });
  mocks.storageList.mockResolvedValue([]);
  mocks.findOrphanFileKeys.mockReturnValue([]);
  mocks.ensureUpcomingSessions.mockResolvedValue(0);
  mocks.generateDueInvoices.mockResolvedValue({ generated: 0, skipped: 0 });
  mocks.resumeDueEnrollments.mockResolvedValue(0);
  mocks.runReminderJobs.mockResolvedValue({
    classRemindersSent: 0,
    paymentRemindersSent: 0,
    birthdayEmailsSent: 0,
    trialFollowUpsSent: 0,
    agreementRemindersSent: 0,
    verificationRemindersSent: 0,
  });
  mocks.processCampaigns.mockResolvedValue(0);
  mocks.appSettingFindUnique.mockResolvedValue(null);
  mocks.appSettingUpsert.mockResolvedValue(undefined);
  mocks.prismaDeleteMany.mockResolvedValue({ count: 0 });
  mocks.prismaFindMany.mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("runScheduledJobs orphan sweep isolation", () => {
  it("logs the sweep failure and continues all later jobs when storage.list throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
    mocks.storageList.mockRejectedValue(new Error("S3 unavailable"));
    mocks.getMembershipsSettings.mockResolvedValue({
      autoGenerateInvoices: true,
      invoiceDueDays: 14,
    });
    mocks.ensureUpcomingSessions.mockResolvedValue(3);
    mocks.resumeDueEnrollments.mockResolvedValue(1);
    mocks.generateDueInvoices.mockResolvedValue({ generated: 2, skipped: 1 });
    mocks.runReminderJobs.mockResolvedValue({
      classRemindersSent: 2,
      paymentRemindersSent: 3,
      birthdayEmailsSent: 4,
      trialFollowUpsSent: 5,
      agreementRemindersSent: 6,
      verificationRemindersSent: 7,
    });
    mocks.processCampaigns.mockResolvedValue(2);

    const result = await runScheduledJobs(new Date("2026-12-30T12:00:00.000Z"));

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(
      "[cron] orphan file sweep failed; continuing scheduled jobs:",
      "S3 unavailable",
    );
    expect(mocks.findOrphanFileKeys).not.toHaveBeenCalled();
    expect(result.prunedFiles).toBeUndefined();
    expect(result.prunedFileKeys).toBeUndefined();

    expect(result.generatedSessions).toBe(3);
    expect(result.resumedEnrollments).toBe(1);
    expect(mocks.generateDueInvoices).toHaveBeenCalledTimes(1);
    expect(result.generatedInvoices).toBe(2);
    expect(result.skippedInvoices).toBe(1);
    expect(mocks.runReminderJobs).toHaveBeenCalledTimes(1);
    expect(result.classRemindersSent).toBe(2);
    expect(result.paymentRemindersSent).toBe(3);
    expect(result.birthdayEmailsSent).toBe(4);
    expect(result.trialFollowUpsSent).toBe(5);
    expect(result.agreementRemindersSent).toBe(6);
    expect(result.verificationRemindersSent).toBe(7);
    expect(result.campaignsSent).toBe(2);

    expect(mocks.ensureUpcomingSessions).toHaveBeenCalledTimes(1);
    expect(mocks.processCampaigns).toHaveBeenCalledTimes(1);
  });
});
