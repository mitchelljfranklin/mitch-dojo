import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  createMembershipPlan: vi.fn(),
  updateMembershipPlan: vi.fn(),
  deleteMembershipPlan: vi.fn(),
  setMembershipPlanActive: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  prisma: {
    membershipPlan: { findUnique: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  getCurrentUser: vi.fn(async () => ({ id: "staff-1" })),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/db/memberships", () => ({
  createMembershipPlan: mocks.createMembershipPlan,
  deleteMembershipPlan: mocks.deleteMembershipPlan,
  enrollStudent: vi.fn(),
  endEnrollment: vi.fn(),
  generateDueInvoices: vi.fn(),
  listMembershipPlans: vi.fn(),
  pauseEnrollment: vi.fn(),
  recordBulkPayments: vi.fn(),
  recordPayment: vi.fn(),
  resumeEnrollment: vi.fn(),
  setMembershipPlanActive: mocks.setMembershipPlanActive,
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
    DELETE_MEMBERSHIP_PLAN: "DELETE_MEMBERSHIP_PLAN",
  },
}));
vi.mock("@/lib/settings", () => ({
  getMembershipsSettings: vi.fn(),
}));
vi.mock("@/lib/email/payment-reminder", () => ({
  sendManualPaymentReminder: vi.fn(),
}));
vi.mock("@/lib/db/students", () => ({ findStudentForImport: vi.fn() }));

const {
  createMembershipPlanAction,
  deleteMembershipPlanAction,
  toggleMembershipPlanActiveAction,
  updateMembershipPlanAction,
} = await import("./memberships");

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
  mocks.deleteMembershipPlan.mockResolvedValue(undefined);
  mocks.setMembershipPlanActive.mockResolvedValue(undefined);
  mocks.prisma.membershipPlan.findUnique.mockResolvedValue({
    name: "Monthly",
  });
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

  it("records plan name snapshots on updates, toggles and deletes", async () => {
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
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "UPDATE_MEMBERSHIP_PLAN",
      "MembershipPlan",
      "p1",
      { isActive: false, name: "Monthly" },
    );

    await toggleMembershipPlanActiveAction(
      form({ planId: "p1", isActive: "true" }),
    );
    expect(mocks.logAudit).toHaveBeenLastCalledWith(
      "staff-1",
      "UPDATE_MEMBERSHIP_PLAN",
      "MembershipPlan",
      "p1",
      { isActive: true, name: "Monthly" },
    );

    await deleteMembershipPlanAction(form({ planId: "p1" }));
    expect(mocks.logAudit).toHaveBeenLastCalledWith(
      "staff-1",
      "DELETE_MEMBERSHIP_PLAN",
      "MembershipPlan",
      "p1",
      { name: "Monthly" },
    );
  });

  it("handles stale plan ids without throwing", async () => {
    mocks.updateMembershipPlan.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    expect(
      await updateMembershipPlanAction(
        undefined,
        form({
          planId: "gone",
          name: "Monthly",
          planType: "RECURRING",
          billingPeriod: "MONTHLY",
          price: "50.00",
        }),
      ),
    ).toEqual({ error: "errors.invalid" });

    mocks.prisma.membershipPlan.findUnique.mockResolvedValueOnce(null);
    await toggleMembershipPlanActiveAction(
      form({ planId: "gone", isActive: "true" }),
    );
    expect(mocks.setMembershipPlanActive).not.toHaveBeenCalled();

    mocks.deleteMembershipPlan.mockRejectedValueOnce(
      new Error("Record to delete not found."),
    );
    await expect(
      deleteMembershipPlanAction(form({ planId: "gone" })),
    ).rejects.toThrow();
    expect(mocks.redirect).toHaveBeenCalledWith(
      expect.stringContaining("planError=errors.invalid"),
    );

    mocks.deleteMembershipPlan.mockRejectedValueOnce(
      new Error("Foreign key constraint failed on the field: planId"),
    );
    await expect(
      deleteMembershipPlanAction(form({ planId: "p1" })),
    ).rejects.toThrow();
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      expect.stringContaining("planError=errors.hasEnrollments"),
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
