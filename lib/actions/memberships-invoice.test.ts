import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  createInvoice: vi.fn(),
  voidInvoice: vi.fn(),
  sendManualPaymentReminder: vi.fn(),
  logAudit: vi.fn(),
  redirect: vi.fn(),
  prisma: {
    student: { findUnique: vi.fn() },
    location: { findUnique: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  getCurrentUser: vi.fn(async () => ({ id: "staff-1" })),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/db/memberships", () => ({
  createMembershipPlan: vi.fn(),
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
  updateMembershipPlan: vi.fn(),
  voidInvoice: mocks.voidInvoice,
  createInvoice: mocks.createInvoice,
  deletePayment: vi.fn(),
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: { CREATE_INVOICE: "CREATE_INVOICE" },
}));
vi.mock("@/lib/settings", () => ({
  getMembershipsSettings: vi.fn(),
}));
vi.mock("@/lib/email/payment-reminder", () => ({
  sendManualPaymentReminder: mocks.sendManualPaymentReminder,
}));
vi.mock("@/lib/db/students", () => ({ findStudentForImport: vi.fn() }));

const { createInvoiceAction, sendInvoiceReminderAction, voidInvoiceAction } =
  await import("./memberships");
const { resetRateLimitStore } = await import("@/lib/rate-limit");

function form(
  fields: Record<string, string>,
  items: { description: string; quantity: string; unitPrice: string }[],
): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  for (const item of items) {
    data.append("itemDescription", item.description);
    data.append("itemQuantity", item.quantity);
    data.append("itemUnitPrice", item.unitPrice);
  }
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.prisma.student.findUnique.mockResolvedValue({ id: "s1" });
  mocks.prisma.location.findUnique.mockResolvedValue({ id: "loc1" });
  mocks.createInvoice.mockResolvedValue({ id: "inv1", number: 9045 });
  mocks.sendManualPaymentReminder.mockResolvedValue({ outcome: "sent" });
  mocks.logAudit.mockResolvedValue(undefined);
  resetRateLimitStore();
});

describe("sendInvoiceReminderAction", () => {
  function reminderForm(invoiceId: string): FormData {
    const data = new FormData();
    data.set("invoiceId", invoiceId);
    return data;
  }

  it("prevents a double-click duplicate with a per-invoice rate limit", async () => {
    const first = await sendInvoiceReminderAction(
      undefined,
      reminderForm("inv-1"),
    );
    expect(first).toEqual({ ok: true, message: "sent" });
    const second = await sendInvoiceReminderAction(
      undefined,
      reminderForm("inv-1"),
    );
    expect(second).toEqual({ error: "rateLimited" });
    expect(mocks.sendManualPaymentReminder).toHaveBeenCalledTimes(1);
  });
});

describe("createInvoiceAction", () => {
  it("returns field errors for invalid line items and dates", async () => {
    const result = await createInvoiceAction(
      undefined,
      form(
        {
          studentId: "s1",
          issueDate: "2026-12-27",
          dueDate: "2026-12-01",
        },
        [{ description: "", quantity: "0", unitPrice: "0" }],
      ),
    );
    expect(mocks.createInvoice).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      fieldErrors: {
        "items.0.description": "itemDescriptionRequired",
        "items.0.quantity": "quantityInvalid",
        "items.0.unitPrice": "priceInvalid",
        dueDate: "dueBeforeIssue",
      },
    });
  });

  it("returns a location field error when the chosen location no longer exists", async () => {
    mocks.prisma.location.findUnique.mockResolvedValue(null);
    const result = await createInvoiceAction(
      undefined,
      form(
        {
          studentId: "s1",
          issueDate: "2026-12-27",
          dueDate: "2027-01-10",
          locationId: "gone",
        },
        [{ description: "Fee", quantity: "1", unitPrice: "10.00" }],
      ),
    );
    expect(mocks.createInvoice).not.toHaveBeenCalled();
    expect(result).toEqual({
      error: "locationMissing",
      fieldErrors: { locationId: "locationMissing" },
    });
  });

  it("returns a validation error instead of calling createInvoice for an overflowing total", async () => {
    const result = await createInvoiceAction(
      undefined,
      form(
        {
          studentId: "s1",
          issueDate: "2026-12-27",
          dueDate: "2027-01-10",
        },
        [
          {
            description: "Huge fee",
            quantity: "999",
            unitPrice: "999999.99",
          },
          {
            description: "Second huge fee",
            quantity: "999",
            unitPrice: "999999.99",
          },
        ],
      ),
    );
    expect(mocks.createInvoice).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      error: "amountTooLarge",
      fieldErrors: { items: "amountTooLarge" },
    });
  });

  it("creates a manual invoice from items with issue/due dates and no plan", async () => {
    const result = await createInvoiceAction(
      undefined,
      form(
        {
          studentId: "s1",
          planId: "NONE",
          issueDate: "2026-12-27",
          dueDate: "2027-01-10",
          locationId: "loc1",
          notes: "Grading fee",
        },
        [
          {
            description: "Karate grading fee",
            quantity: "2",
            unitPrice: "32.50",
          },
        ],
      ),
    );
    expect(result).toEqual({ ok: true, message: "created" });
    expect(mocks.createInvoice).toHaveBeenCalledWith(
      expect.objectContaining({
        studentId: "s1",
        planId: null,
        items: [
          {
            description: "Karate grading fee",
            quantity: 2,
            unitPriceCents: 3250,
          },
        ],
        issueDate: new Date("2026-12-27T00:00:00.000Z"),
        dueDate: new Date("2027-01-10T00:00:00.000Z"),
        locationId: "loc1",
      }),
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "CREATE_INVOICE",
      "Invoice",
      "inv1",
      { number: 9045, studentId: "s1", planId: null, itemCount: 1 },
    );
  });
});

describe("stale invoice handling", () => {
  it("routes a missing invoice on void to the list page", async () => {
    mocks.voidInvoice.mockRejectedValueOnce(new Error("Invoice not found."));
    await expect(
      voidInvoiceAction(form({ invoiceId: "inv_gone" }, [])),
    ).rejects.toThrow();
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/memberships/invoices?invoiceError=invoiceMissing",
    );
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("returns a field error when the selected plan disappears during invoice creation", async () => {
    mocks.createInvoice.mockRejectedValueOnce(
      new Error("That plan no longer exists."),
    );
    const result = await createInvoiceAction(
      undefined,
      form(
        {
          studentId: "s1",
          planId: "plan-gone",
          issueDate: "2026-12-27",
          dueDate: "2027-01-10",
        },
        [{ description: "Fee", quantity: "1", unitPrice: "10.00" }],
      ),
    );
    expect(result).toMatchObject({
      error: "invalid",
      fieldErrors: { planId: "invalid" },
    });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});
