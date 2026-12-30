import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  hasPermission: vi.fn(() => true),
  tx: {
    $queryRaw: vi.fn(),
    student: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    membershipPlan: { findUnique: vi.fn() },
    enrollment: { findFirst: vi.fn(), create: vi.fn() },
  },
  prisma: {
    $transaction: vi.fn(),
    student: { findUnique: vi.fn() },
    membershipPlan: { findUnique: vi.fn() },
    enrollment: { findFirst: vi.fn() },
  },
  enrollStudent: vi.fn(),
  createInvoice: vi.fn(),
  isInvoiceNumberConflict: vi.fn((_error: unknown) => false),
  setTrialStage: vi.fn(),
  logAudit: vi.fn(),
  getMembershipsSettings: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/permissions", () => ({
  PERMISSIONS: {
    STUDENTS_EDIT: "students:edit",
    MEMBERSHIPS_EDIT: "memberships:edit",
  },
  hasPermission: mocks.hasPermission,
}));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/db/trials", () => ({
  canTransition: () => true,
  setTrialStage: mocks.setTrialStage,
}));
vi.mock("@/lib/db/memberships", () => ({
  addDays: vi.fn(),
  createInvoice: mocks.createInvoice,
  enrollStudent: mocks.enrollStudent,
  isInvoiceNumberConflict: mocks.isInvoiceNumberConflict,
  startOfToday: vi.fn(),
}));
vi.mock("@/lib/settings", () => ({
  getMembershipsSettings: mocks.getMembershipsSettings,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    CREATE_ENROLLMENT: "CREATE_ENROLLMENT",
    CREATE_INVOICE: "CREATE_INVOICE",
    UPDATE_TRIAL_STAGE: "UPDATE_TRIAL_STAGE",
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { convertTrialAction, setTrialStageAction } = await import("./trials");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.hasPermission.mockReturnValue(true);
  mocks.requirePermission.mockResolvedValue({
    id: "staff-1",
    permissions: ["students:edit", "memberships:edit"],
  });
  mocks.prisma.student.findUnique.mockResolvedValue({
    trialStage: "FIRST_CLASS",
  });
  mocks.tx.$queryRaw.mockResolvedValue([{ id: "s1" }]);
  mocks.tx.student.findUnique.mockResolvedValue({
    trialStage: "FIRST_CLASS",
  });
  mocks.tx.student.update.mockResolvedValue(undefined);
  mocks.tx.enrollment.findFirst.mockResolvedValue({ id: "e1" });
  mocks.tx.enrollment.create.mockResolvedValue({ id: "e1" });
  mocks.tx.membershipPlan.findUnique.mockResolvedValue({ id: "p1" });
  mocks.prisma.$transaction.mockImplementation(
    (callback: (tx: typeof mocks.tx) => Promise<unknown>) => callback(mocks.tx),
  );
  mocks.prisma.membershipPlan.findUnique.mockResolvedValue({
    id: "p1",
    name: "Adult plan",
    planType: "RECURRING",
    billingPeriod: "MONTHLY",
    priceCents: 18000,
    isActive: true,
  });
  mocks.prisma.enrollment.findFirst.mockResolvedValue({ id: "e1" });
  mocks.getMembershipsSettings.mockResolvedValue({
    invoiceDueDays: 14,
    taxRatePercent: 0,
  });
  mocks.enrollStudent.mockResolvedValue({
    outcome: "created",
    enrollmentId: "e1",
  });
  mocks.isInvoiceNumberConflict.mockReturnValue(false);
  mocks.createInvoice.mockResolvedValue({
    id: "inv1",
    number: 9044,
    status: "OPEN",
  });
  mocks.setTrialStage.mockResolvedValue(undefined);
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("setTrialStageAction", () => {
  it("rejects conversion so the Convert sheet workflow cannot be bypassed", async () => {
    await setTrialStageAction(
      form({
        studentId: "s1",
        stage: "CONVERTED",
        confirmed: "1",
      }),
    );

    expect(mocks.prisma.student.findUnique).not.toHaveBeenCalled();
    expect(mocks.setTrialStage).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("requires explicit confirmation before marking a trial lost", async () => {
    await setTrialStageAction(form({ studentId: "s1", stage: "LOST" }));

    expect(mocks.setTrialStage).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("applies a confirmed lost transition and a direct stage move", async () => {
    await setTrialStageAction(
      form({ studentId: "s1", stage: "LOST", confirmed: "1" }),
    );
    expect(mocks.setTrialStage).toHaveBeenCalledWith("s1", "LOST");
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "UPDATE_TRIAL_STAGE",
      "Student",
      "s1",
      { from: "FIRST_CLASS", to: "LOST" },
    );

    mocks.setTrialStage.mockClear();
    await setTrialStageAction(form({ studentId: "s1", stage: "CONTACTED" }));
    expect(mocks.setTrialStage).toHaveBeenCalledWith("s1", "CONTACTED");
  });
});

describe("convertTrialAction", () => {
  it("rejects an invalid start date when a plan enrollment is requested", async () => {
    const result = await convertTrialAction(
      undefined,
      form({ studentId: "s1", planId: "p1", startDate: "2026-02-31" }),
    );
    expect(result).toEqual({ ok: false, message: "invalidDate" });
    expect(mocks.setTrialStage).not.toHaveBeenCalled();
  });

  it("converts plainly without a start date or billing permission", async () => {
    mocks.requirePermission.mockResolvedValue({
      id: "staff-1",
      permissions: ["students:edit"],
    });
    mocks.hasPermission.mockReturnValue(false);
    const result = await convertTrialAction(
      undefined,
      form({ studentId: "s1" }),
    );
    expect(result).toMatchObject({
      ok: true,
      message: "converted",
      result: { enrollment: null, invoice: null },
    });
    expect(mocks.prisma.membershipPlan.findUnique).not.toHaveBeenCalled();
    expect(mocks.enrollStudent).not.toHaveBeenCalled();
    expect(mocks.createInvoice).not.toHaveBeenCalled();
    expect(mocks.setTrialStage).toHaveBeenCalledWith(
      "s1",
      "CONVERTED",
      mocks.tx,
    );
  });

  it("converts plainly when there are no active plans even with billing permission", async () => {
    const result = await convertTrialAction(
      undefined,
      form({ studentId: "s1", planId: "", startDate: "" }),
    );
    expect(result).toMatchObject({
      ok: true,
      message: "converted",
      result: { enrollment: null, invoice: null },
    });
    expect(mocks.enrollStudent).not.toHaveBeenCalled();
  });

  it("rejects a selected plan that is missing or inactive instead of dropping it", async () => {
    mocks.prisma.membershipPlan.findUnique.mockResolvedValueOnce(null);
    const missing = await convertTrialAction(
      undefined,
      form({ studentId: "s1", planId: "missing", startDate: "2026-12-27" }),
    );
    expect(missing).toEqual({ ok: false, message: "planUnavailable" });
    expect(mocks.setTrialStage).not.toHaveBeenCalled();

    mocks.prisma.membershipPlan.findUnique.mockResolvedValueOnce({
      id: "inactive",
      name: "Old plan",
      planType: "RECURRING",
      billingPeriod: "MONTHLY",
      priceCents: 1000,
      isActive: false,
    });
    const inactive = await convertTrialAction(
      undefined,
      form({ studentId: "s1", planId: "inactive", startDate: "2026-12-27" }),
    );
    expect(inactive).toEqual({ ok: false, message: "planUnavailable" });
    expect(mocks.setTrialStage).not.toHaveBeenCalled();

    mocks.hasPermission.mockReturnValue(false);
    const withoutPermission = await convertTrialAction(
      undefined,
      form({ studentId: "s1", planId: "p1", startDate: "2026-12-27" }),
    );
    expect(withoutPermission).toEqual({
      ok: false,
      message: "planUnavailable",
    });
    expect(mocks.setTrialStage).not.toHaveBeenCalled();
  });

  it("uses the start date for enrollment, first invoice due date and next cycle", async () => {
    const result = await convertTrialAction(
      undefined,
      form({
        studentId: "s1",
        planId: "p1",
        startDate: "2026-12-27",
        createFirstInvoice: "on",
      }),
    );
    expect(mocks.enrollStudent).toHaveBeenCalledWith(
      {
        studentId: "s1",
        planId: "p1",
        startDate: new Date("2026-12-27T00:00:00.000Z"),
        nextInvoiceDate: new Date("2027-01-27T00:00:00.000Z"),
        billingAnchorDay: 27,
      },
      mocks.tx,
    );
    expect(mocks.createInvoice).toHaveBeenCalledWith(
      expect.objectContaining({
        studentId: "s1",
        planId: "p1",
        enrollmentId: "e1",
        issueDate: new Date("2026-12-27T00:00:00.000Z"),
        dueDate: new Date("2027-01-10T00:00:00.000Z"),
      }),
      mocks.tx,
    );
    expect(result).toMatchObject({
      ok: true,
      result: {
        studentStatus: "ACTIVE",
        trialStage: "CONVERTED",
        enrollment: { planName: "Adult plan", status: "ACTIVE" },
        invoice: {
          id: "inv1",
          number: 9044,
          totalCents: 18000,
          status: "OPEN",
        },
      },
    });
  });

  it("rolls back the conversion when invoice creation fails", async () => {
    mocks.createInvoice.mockRejectedValueOnce(new Error("invoice failed"));
    const result = await convertTrialAction(
      undefined,
      form({
        studentId: "s1",
        planId: "p1",
        startDate: "2026-12-27",
        createFirstInvoice: "on",
      }),
    );
    expect(result).toEqual({ ok: false, message: "conversionFailed" });
    expect(mocks.setTrialStage).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("retries the whole transaction on an invoice number collision", async () => {
    mocks.createInvoice
      .mockRejectedValueOnce(new Error("P2002"))
      .mockResolvedValueOnce({ id: "inv1", number: 9044, status: "OPEN" });
    mocks.isInvoiceNumberConflict.mockImplementation(
      (error: unknown) => error instanceof Error && error.message === "P2002",
    );
    const result = await convertTrialAction(
      undefined,
      form({
        studentId: "s1",
        planId: "p1",
        startDate: "2026-12-27",
        createFirstInvoice: "on",
      }),
    );
    expect(result).toMatchObject({ ok: true });
    expect(mocks.prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(mocks.isInvoiceNumberConflict).toHaveBeenCalledTimes(1);
  });
});
