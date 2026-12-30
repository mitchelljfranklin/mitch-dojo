import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  enrollStudent: vi.fn(),
  findStudentForImport: vi.fn(),
  listMembershipPlans: vi.fn(),
  startOfToday: vi.fn(),
  logAudit: vi.fn(),
  enrollmentFindMany: vi.fn(),
  tx: {},
  transaction: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  getCurrentUser: vi.fn(async () => ({ id: "staff-1" })),
}));
vi.mock("next-intl/server", () => ({
  getTranslations:
    async () => (key: string, values?: Record<string, unknown>) =>
      values
        ? `${key}(${Object.entries(values)
            .map(([name, value]) => `${name}=${String(value)}`)
            .join(",")})`
        : key,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    enrollment: { findMany: mocks.enrollmentFindMany },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/lib/db/memberships", () => ({
  createMembershipPlan: vi.fn(),
  deleteMembershipPlan: vi.fn(),
  enrollStudent: mocks.enrollStudent,
  endEnrollment: vi.fn(),
  generateDueInvoices: vi.fn(),
  listMembershipPlans: mocks.listMembershipPlans,
  pauseEnrollment: vi.fn(),
  recordBulkPayments: vi.fn(),
  recordPayment: vi.fn(),
  resumeEnrollment: vi.fn(),
  setMembershipPlanActive: vi.fn(),
  startOfToday: mocks.startOfToday,
  updateMembershipPlan: vi.fn(),
  voidInvoice: vi.fn(),
  createInvoice: vi.fn(),
  deletePayment: vi.fn(),
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    IMPORT_ENROLLMENT: "IMPORT_ENROLLMENT",
    CREATE_MEMBERSHIP_PLAN: "CREATE_MEMBERSHIP_PLAN",
    UPDATE_MEMBERSHIP_PLAN: "UPDATE_MEMBERSHIP_PLAN",
    DELETE_MEMBERSHIP_PLAN: "DELETE_MEMBERSHIP_PLAN",
  },
}));
vi.mock("@/lib/settings", () => ({
  getMembershipsSettings: vi.fn(),
}));
vi.mock("@/lib/email/payment-reminder", () => ({
  sendManualPaymentReminder: vi.fn(),
}));
vi.mock("@/lib/db/students", () => ({
  findStudentForImport: mocks.findStudentForImport,
}));

const { commitEnrollmentsImportAction } = await import("./memberships");

function csvForm(csv: string): FormData {
  const form = new FormData();
  form.set("file", new File([csv], "enrollments.csv", { type: "text/csv" }));
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.startOfToday.mockReturnValue(new Date("2026-12-30T00:00:00.000Z"));
  mocks.listMembershipPlans.mockResolvedValue([
    {
      id: "plan-1",
      name: "Monthly",
      isActive: true,
      planType: "RECURRING",
    },
  ]);
  mocks.findStudentForImport.mockImplementation(
    async (lookup: { email?: string }) => ({
      status: "found",
      studentId: `student-${lookup.email?.split("@")[0] ?? "x"}`,
    }),
  );
  mocks.enrollmentFindMany.mockResolvedValue([]);
  mocks.logAudit.mockResolvedValue(undefined);
  mocks.transaction.mockImplementation(
    async (callback: (tx: unknown) => Promise<unknown>) => callback(mocks.tx),
  );
});

const TRANSACTION_OPTIONS = { timeout: 60_000, maxWait: 10_000 };

describe("commitEnrollmentsImportAction", () => {
  it("enrolls every CSV row in one sorted transaction", async () => {
    mocks.enrollStudent.mockResolvedValue({
      outcome: "created",
      enrollmentId: "enrollment-1",
      planName: "Monthly",
    });

    const result = await commitEnrollmentsImportAction(
      undefined,
      csvForm(
        "Email,Plan,StartDate\nb@example.test,Monthly,\na@example.test,Monthly,\nc@example.test,Missing,\n",
      ),
    );

    expect(result).toMatchObject({ ok: true });
    if (result?.ok) {
      expect(result.message).toContain("created=2");
      expect(result.message).toContain("skipped=0");
      expect(result.summary).toMatchObject({
        created: 2,
        failed: 1,
        errors: ["unknownPlan(row=4,plan=Missing)"],
      });
    }
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.transaction).toHaveBeenCalledWith(
      expect.any(Function),
      TRANSACTION_OPTIONS,
    );
    expect(mocks.enrollStudent).toHaveBeenCalledTimes(2);
    expect(mocks.enrollStudent.mock.calls[0]![0]).toMatchObject({
      studentId: "student-a",
    });
    for (const call of mocks.enrollStudent.mock.calls) {
      expect(call[1]).toBe(mocks.tx);
    }
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "IMPORT_ENROLLMENT",
      "Enrollment",
      undefined,
      { created: 2, skipped: 0, failed: 1 },
    );
  });

  it("rolls back the whole batch and reports the failing row when a row fails", async () => {
    mocks.enrollStudent
      .mockResolvedValueOnce({
        outcome: "created",
        enrollmentId: "enrollment-1",
        planName: "Monthly",
      })
      .mockRejectedValueOnce(new Error("database failure"));

    const result = await commitEnrollmentsImportAction(
      undefined,
      csvForm(
        "Email,Plan,StartDate\nb@example.test,Monthly,\na@example.test,Monthly,\n",
      ),
    );

    expect(result).toMatchObject({ ok: false });
    if (result && !result.ok) {
      expect(result.error).toContain("problems");
      expect(result.error).toContain("enrollFailed");
      expect(result.error).toContain("row=2");
      expect(result.error).toContain("created=0");
    }
    expect(mocks.transaction).toHaveBeenCalledWith(
      expect.any(Function),
      TRANSACTION_OPTIONS,
    );
    expect(mocks.enrollStudent).toHaveBeenCalledTimes(2);
    expect(mocks.enrollStudent.mock.calls[0]![0]).toMatchObject({
      studentId: "student-a",
    });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("returns a generic error when the transaction fails outside a specific row", async () => {
    mocks.transaction.mockRejectedValueOnce(new Error("connection lost"));

    const result = await commitEnrollmentsImportAction(
      undefined,
      csvForm(
        "Email,Plan,StartDate\nb@example.test,Monthly,\na@example.test,Monthly,\n",
      ),
    );

    expect(result).toEqual({ ok: false, error: "importFailed" });
    expect(mocks.enrollStudent).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});
