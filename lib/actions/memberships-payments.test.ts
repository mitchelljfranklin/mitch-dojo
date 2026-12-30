import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  recordPayment: vi.fn(),
  recordBulkPayments: vi.fn(),
  deletePayment: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn((url: string) => {
    const error = new Error("NEXT_REDIRECT") as Error & { digest: string };
    error.digest = url;
    throw error;
  }),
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
vi.mock("@/lib/db/memberships", () => ({
  createMembershipPlan: vi.fn(),
  deleteMembershipPlan: vi.fn(),
  enrollStudent: vi.fn(),
  endEnrollment: vi.fn(),
  generateDueInvoices: vi.fn(),
  listMembershipPlans: vi.fn(),
  pauseEnrollment: vi.fn(),
  recordBulkPayments: mocks.recordBulkPayments,
  recordPayment: mocks.recordPayment,
  resumeEnrollment: vi.fn(),
  setMembershipPlanActive: vi.fn(),
  startOfToday: vi.fn(),
  updateMembershipPlan: vi.fn(),
  voidInvoice: vi.fn(),
  createInvoice: vi.fn(),
  deletePayment: mocks.deletePayment,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    RECORD_PAYMENT: "RECORD_PAYMENT",
    DELETE_PAYMENT: "DELETE_PAYMENT",
  },
}));
vi.mock("@/lib/settings", () => ({
  getMembershipsSettings: vi.fn(),
}));
vi.mock("@/lib/email/payment-reminder", () => ({
  sendManualPaymentReminder: vi.fn(),
}));
vi.mock("@/lib/db/students", () => ({ findStudentForImport: vi.fn() }));

const { deletePaymentAction, recordBulkPaymentsAction, recordPaymentAction } =
  await import("./memberships");

function form(values: Record<string, string>, invoiceIds: string[] = []) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  for (const id of invoiceIds) data.append("invoiceIds", id);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({
    id: "staff-1",
    permissions: [],
  });
  mocks.logAudit.mockResolvedValue(undefined);
  mocks.redirect.mockImplementation((url: string) => {
    const error = new Error("NEXT_REDIRECT") as Error & { digest: string };
    error.digest = url;
    throw error;
  });
});

describe("recordPaymentAction audit", () => {
  it("logs the payment id and invoice reference", async () => {
    mocks.recordPayment.mockResolvedValue({
      id: "pay_1",
      invoiceId: "inv_1",
      amountCents: 1000,
    });
    const result = await recordPaymentAction(
      undefined,
      form({
        invoiceId: "inv_1",
        amount: "10.00",
        method: "CASH",
        paidAt: "2026-12-27",
        reference: "",
      }),
    );
    expect(result).toEqual({ ok: true, message: "recordedPayment" });
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "RECORD_PAYMENT",
      "Payment",
      "pay_1",
      { invoiceId: "inv_1", amountCents: 1000, method: "CASH" },
    );
  });
});

describe("recordBulkPaymentsAction audit", () => {
  it("logs each created payment with its own id, invoice and amount", async () => {
    mocks.recordBulkPayments.mockResolvedValue({
      recorded: 2,
      skipped: 0,
      recordedInvoiceIds: ["inv_1", "inv_2"],
      recordedPayments: [
        { paymentId: "pay_1", invoiceId: "inv_1", amountCents: 4000 },
        { paymentId: "pay_2", invoiceId: "inv_2", amountCents: 3000 },
      ],
    });
    const result = await recordBulkPaymentsAction(
      undefined,
      form({ method: "CASH", paidAt: "2026-12-27", reference: "" }, [
        "inv_1",
        "inv_2",
      ]),
    );
    expect(result).toMatchObject({ ok: true });
    expect(mocks.logAudit).toHaveBeenCalledTimes(2);
    expect(mocks.logAudit).toHaveBeenNthCalledWith(
      1,
      "staff-1",
      "RECORD_PAYMENT",
      "Payment",
      "pay_1",
      {
        invoiceId: "inv_1",
        amountCents: 4000,
        method: "CASH",
        bulk: true,
      },
    );
    expect(mocks.logAudit).toHaveBeenNthCalledWith(
      2,
      "staff-1",
      "RECORD_PAYMENT",
      "Payment",
      "pay_2",
      {
        invoiceId: "inv_2",
        amountCents: 3000,
        method: "CASH",
        bulk: true,
      },
    );
  });
});

describe("deletePaymentAction audit and errors", () => {
  it("audits the deleted payment id and actual invoice, ignoring a forged invoice id", async () => {
    mocks.deletePayment.mockResolvedValue({
      paymentId: "pay_1",
      invoiceId: "inv_real",
      invoiceNumber: 1042,
      amountCents: 4000,
      method: "CASH",
      paidAt: new Date("2026-12-27T00:00:00.000Z"),
      reference: null,
    });
    const data = form({ paymentId: "pay_1", invoiceId: "inv_forged" });
    await deletePaymentAction(data);

    expect(mocks.deletePayment).toHaveBeenCalledWith("pay_1");
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "DELETE_PAYMENT",
      "Payment",
      "pay_1",
      {
        invoiceId: "inv_real",
        invoiceNumber: 1042,
        amountCents: 4000,
        method: "CASH",
        label: "Invoice #1042 payment",
      },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      "/memberships/invoices/inv_real",
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/memberships/invoices");
    expect(mocks.revalidatePath).not.toHaveBeenCalledWith(
      "/memberships/invoices/inv_forged",
    );
  });

  it("redirects with a translated error when the payment is gone or void", async () => {
    mocks.deletePayment.mockRejectedValueOnce(new Error("Payment not found."));
    await expect(
      deletePaymentAction(form({ paymentId: "pay_1", invoiceId: "inv_1" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/memberships/invoices/inv_1?invoiceError=paymentMissing",
    );
    expect(mocks.logAudit).not.toHaveBeenCalled();

    mocks.deletePayment.mockRejectedValueOnce(
      new Error("This invoice is void - its payments cannot be deleted."),
    );
    await expect(
      deletePaymentAction(form({ paymentId: "pay_1", invoiceId: "inv_1" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/memberships/invoices/inv_1?invoiceError=paymentVoid",
    );

    mocks.deletePayment.mockRejectedValueOnce(
      new Error("This invoice is void - its payments cannot be deleted."),
    );
    await expect(
      deletePaymentAction(
        form({ paymentId: "pay_1", invoiceId: "../admin?x=1" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/memberships/invoices?invoiceError=paymentVoid",
    );
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("routes a missing invoice to the list page so the error toast can render", async () => {
    mocks.deletePayment.mockRejectedValueOnce(new Error("Invoice not found."));
    await expect(
      deletePaymentAction(form({ paymentId: "pay_1", invoiceId: "inv_gone" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/memberships/invoices?invoiceError=invoiceMissing",
    );
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});
