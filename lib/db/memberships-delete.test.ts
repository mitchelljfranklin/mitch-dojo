import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentDelete: vi.fn(),
  invoiceFindUnique: vi.fn(),
  invoiceUpdate: vi.fn(),
}));

const tx = {
  $queryRaw: mocks.queryRaw,
  payment: {
    findUnique: mocks.paymentFindUnique,
    delete: mocks.paymentDelete,
  },
  invoice: {
    findUnique: mocks.invoiceFindUnique,
    update: mocks.invoiceUpdate,
  },
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: vi.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    ),
  },
}));

const { deletePayment } = await import("./memberships");

const PAID_AT = new Date("2026-12-27T00:00:00.000Z");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.queryRaw.mockResolvedValue([{ id: "inv_1" }]);
  mocks.paymentFindUnique
    .mockResolvedValueOnce({ invoiceId: "inv_1" })
    .mockResolvedValueOnce({
      id: "pay_1",
      invoiceId: "inv_1",
      amountCents: 4000,
      method: "CASH",
      paidAt: PAID_AT,
      reference: "RCP-1",
    });
  mocks.invoiceFindUnique.mockResolvedValue({
    id: "inv_1",
    number: 1042,
    status: "PAID",
    items: [{ quantity: 1, unitPriceCents: 4000 }],
    payments: [{ id: "pay_1", amountCents: 4000 }],
  });
  mocks.paymentDelete.mockResolvedValue({ id: "pay_1" });
  mocks.invoiceUpdate.mockResolvedValue({ id: "inv_1" });
});

describe("deletePayment", () => {
  it("locks the invoice, deletes the payment and restores the open status", async () => {
    const result = await deletePayment("pay_1");

    expect(result).toEqual({
      paymentId: "pay_1",
      invoiceId: "inv_1",
      invoiceNumber: 1042,
      amountCents: 4000,
      method: "CASH",
      paidAt: PAID_AT,
      reference: "RCP-1",
    });
    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);
    expect(mocks.queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.paymentDelete.mock.invocationCallOrder[0]!,
    );
    expect(mocks.paymentDelete).toHaveBeenCalledWith({
      where: { id: "pay_1" },
    });
    expect(mocks.invoiceUpdate).toHaveBeenCalledWith({
      where: { id: "inv_1" },
      data: { status: "OPEN" },
    });
  });

  it("keeps the invoice PAID when another payment still covers it", async () => {
    mocks.invoiceFindUnique.mockResolvedValue({
      id: "inv_1",
      number: 1042,
      status: "PAID",
      items: [{ quantity: 1, unitPriceCents: 3000 }],
      payments: [
        { id: "pay_1", amountCents: 1000 },
        { id: "pay_2", amountCents: 3000 },
      ],
    });
    mocks.paymentFindUnique.mockReset();
    mocks.paymentFindUnique
      .mockResolvedValueOnce({ invoiceId: "inv_1" })
      .mockResolvedValueOnce({
        id: "pay_1",
        invoiceId: "inv_1",
        amountCents: 1000,
        method: "CASH",
        paidAt: PAID_AT,
        reference: null,
      });

    await deletePayment("pay_1");
    expect(mocks.invoiceUpdate).toHaveBeenCalledWith({
      where: { id: "inv_1" },
      data: { status: "PAID" },
    });
  });

  it("refuses to delete on a void invoice without touching payments", async () => {
    mocks.invoiceFindUnique.mockResolvedValue({
      id: "inv_1",
      number: 1042,
      status: "VOID",
      items: [{ quantity: 1, unitPriceCents: 4000 }],
      payments: [{ id: "pay_1", amountCents: 4000 }],
    });
    await expect(deletePayment("pay_1")).rejects.toThrow("void");
    expect(mocks.paymentDelete).not.toHaveBeenCalled();
    expect(mocks.invoiceUpdate).not.toHaveBeenCalled();
  });

  it("throws when the payment is missing", async () => {
    mocks.paymentFindUnique.mockReset();
    mocks.paymentFindUnique.mockResolvedValueOnce(null);
    await expect(deletePayment("missing")).rejects.toThrow(
      "Payment not found.",
    );
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it("throws when the payment disappears before the delete runs", async () => {
    mocks.paymentFindUnique.mockReset();
    mocks.paymentFindUnique
      .mockResolvedValueOnce({ invoiceId: "inv_1" })
      .mockResolvedValueOnce(null);
    await expect(deletePayment("pay_1")).rejects.toThrow("Payment not found.");
    expect(mocks.paymentDelete).not.toHaveBeenCalled();
  });
});
