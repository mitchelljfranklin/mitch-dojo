import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  invoiceFindUnique: vi.fn(),
  invoiceUpdate: vi.fn(),
  paymentCreate: vi.fn(),
}));

const tx = {
  $queryRaw: mocks.queryRaw,
  invoice: {
    findUnique: mocks.invoiceFindUnique,
    update: mocks.invoiceUpdate,
  },
  payment: { create: mocks.paymentCreate },
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: vi.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    ),
  },
}));

const { recordBulkPayments } = await import("./memberships");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.queryRaw.mockImplementation(
    async (_strings: TemplateStringsArray, ...values: unknown[]) => {
      const id = values[0];
      return typeof id === "string" ? [{ id }] : [];
    },
  );
  mocks.invoiceFindUnique.mockResolvedValue({
    id: "invoice",
    status: "OPEN",
    items: [{ quantity: 1, unitPriceCents: 1000 }],
    payments: [],
  });
  mocks.paymentCreate
    .mockResolvedValueOnce({ id: "payment-a", amountCents: 1000 })
    .mockResolvedValueOnce({ id: "payment-b", amountCents: 1000 });
  mocks.invoiceUpdate.mockResolvedValue({ id: "invoice" });
});

describe("recordBulkPayments", () => {
  it("locks unique invoice ids in sorted order to avoid deadlocks", async () => {
    const result = await recordBulkPayments({
      invoiceIds: ["invoice-b", "invoice-a", "invoice-b"],
      method: "CASH",
      paidAt: new Date("2026-12-27T00:00:00.000Z"),
      reference: null,
      recordedById: null,
    });
    expect(result.recorded).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.recordedPayments).toEqual([
      { paymentId: "payment-a", invoiceId: "invoice-a", amountCents: 1000 },
      { paymentId: "payment-b", invoiceId: "invoice-b", amountCents: 1000 },
    ]);
    const lockedIds = mocks.queryRaw.mock.calls.map(
      (call: unknown[]) => call[1],
    );
    // First pass locks each invoice once in sorted order; the inner payment
    // transaction re-locks the same row it already owns.
    expect(lockedIds).toEqual([
      "invoice-a",
      "invoice-a",
      "invoice-b",
      "invoice-b",
    ]);
  });
});
