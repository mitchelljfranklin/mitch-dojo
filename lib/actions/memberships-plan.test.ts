import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  createMembershipPlan: vi.fn(),
  updateMembershipPlan: vi.fn(),
  logAudit: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  getCurrentUser: vi.fn(async () => ({ id: "staff-1" })),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/memberships", () => ({
  createMembershipPlan: mocks.createMembershipPlan,
  deleteMembershipPlan: vi.fn(),
  enrollStudent: vi.fn(),
  endEnrollment: vi.fn(),
  generateDueInvoices: vi.fn(),
  listMembershipPlans: vi.fn(),
  pauseEnrollment: vi.fn(),
  recordBulkPayments: vi.fn(),
  recordPayment: vi.fn(),
  resumeEnrollment: vi.fn(),
  setMembershipPlanActive: vi.fn(),
  startOfToday: vi.fn(),
  updateMembershipPlan: mocks.updateMembershipPlan,
  voidInvoice: vi.fn(),
  createInvoice: vi.fn(),
  deletePayment: vi.fn(),
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    CREATE_MEMBERSHIP_PLAN: "CREATE_MEMBERSHIP_PLAN",
    UPDATE_MEMBERSHIP_PLAN: "UPDATE_MEMBERSHIP_PLAN",
  },
}));
vi.mock("@/lib/settings", () => ({
  getMembershipsSettings: vi.fn(),
}));
vi.mock("@/lib/email/payment-reminder", () => ({
  sendManualPaymentReminder: vi.fn(),
}));
vi.mock("@/lib/db/students", () => ({ findStudentForImport: vi.fn() }));

const { createMembershipPlanAction, updateMembershipPlanAction } =
  await import("./memberships");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.createMembershipPlan.mockResolvedValue({ id: "p1" });
  mocks.updateMembershipPlan.mockResolvedValue({ id: "p1" });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("membership plan actions", () => {
  it("persists the active toggle on create and edit", async () => {
    await createMembershipPlanAction(
      undefined,
      form({
        name: "Monthly",
        planType: "RECURRING",
        billingPeriod: "MONTHLY",
        price: "50.00",
        isActive: "on",
      }),
    );
    expect(mocks.createMembershipPlan).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: true }),
    );

    await updateMembershipPlanAction(
      undefined,
      form({
        planId: "p1",
        name: "Monthly",
        planType: "RECURRING",
        billingPeriod: "MONTHLY",
        price: "50.00",
      }),
    );
    expect(mocks.updateMembershipPlan).toHaveBeenCalledWith(
      "p1",
      expect.objectContaining({ isActive: false }),
    );
  });

  it("returns inline field errors for invalid plan details", async () => {
    const result = await createMembershipPlanAction(
      undefined,
      form({ name: "", planType: "RECURRING", price: "abc" }),
    );
    expect(mocks.createMembershipPlan).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      fieldErrors: {
        name: "errors.nameRequired",
        price: "errors.priceInvalid",
      },
    });
  });
});
