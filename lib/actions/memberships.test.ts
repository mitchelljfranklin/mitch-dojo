import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  actorId: "actor-1",
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: mocks.actorId,
    permissions: [],
  }),
  getCurrentUser: async () => ({ id: mocks.actorId }),
}));

const {
  pauseEnrollmentAction,
  recordBulkPaymentsAction,
  recordPaymentAction,
  sendInvoiceReminderBulkAction,
} = await import("./memberships");

function form(values: Record<string, string>, invoiceIds: string[] = []) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.append(key, value);
  for (const id of invoiceIds) data.append("invoiceIds", id);
  return data;
}

describe("recordBulkPaymentsAction validation", () => {
  it("asks for a selection when no invoices are supplied", async () => {
    const result = await recordBulkPaymentsAction(
      undefined,
      form({ method: "CASH", paidAt: "2026-12-27" }),
    );
    expect(result).toEqual({ error: "Select at least one invoice." });
  });

  it("rejects too many invoices with a distinct message", async () => {
    const ids = Array.from({ length: 201 }, (_, index) => `inv_${index}`);
    const result = await recordBulkPaymentsAction(
      undefined,
      form({ method: "CASH", paidAt: "2026-12-27" }, ids),
    );
    expect(result).toEqual({
      error: "Choose between 1 and 200 valid invoices.",
    });
  });

  it("rejects over-long invoice ids and references", async () => {
    expect(
      await recordBulkPaymentsAction(
        undefined,
        form({ method: "CASH", paidAt: "2026-12-27" }, ["x".repeat(65)]),
      ),
    ).toEqual({ error: "Choose between 1 and 200 valid invoices." });
    expect(
      await recordBulkPaymentsAction(
        undefined,
        form(
          {
            method: "CASH",
            paidAt: "2026-12-27",
            reference: "r".repeat(121),
          },
          ["inv_1"],
        ),
      ),
    ).toEqual({ error: "Keep the reference to 120 characters or fewer." });
  });

  it("validates method and date before touching the database", async () => {
    expect(
      await recordBulkPaymentsAction(
        undefined,
        form({ method: "CRYPTO", paidAt: "2026-12-27" }, ["inv_1"]),
      ),
    ).toEqual({ error: "Choose a payment method." });
    expect(
      await recordBulkPaymentsAction(
        undefined,
        form({ method: "CASH", paidAt: "not-a-date" }, ["inv_1"]),
      ),
    ).toEqual({ error: "Enter a valid payment date." });
    expect(
      await recordBulkPaymentsAction(
        undefined,
        form({ method: "CASH", paidAt: "2026-02-31" }, ["inv_1"]),
      ),
    ).toEqual({ error: "Enter a valid payment date." });
  });

  it("requires a reference for bulk bank transfers", async () => {
    expect(
      await recordBulkPaymentsAction(
        undefined,
        form({ method: "BANK_TRANSFER", paidAt: "2026-12-27", reference: "" }, [
          "inv_1",
        ]),
      ),
    ).toEqual({ error: "Enter a reference for bank transfers." });
  });
});

describe("recordPaymentAction validation", () => {
  it("requires a bank-transfer reference on the server", async () => {
    expect(
      await recordPaymentAction(
        undefined,
        form({
          invoiceId: "inv_1",
          amount: "10.00",
          method: "BANK_TRANSFER",
          paidAt: "2026-12-27",
          reference: "",
        }),
      ),
    ).toEqual({ error: "Enter a reference for bank transfers." });
  });
});

describe("pauseEnrollmentAction validation", () => {
  it("rejects an over-long pause reason before touching the database", async () => {
    const result = await pauseEnrollmentAction(
      undefined,
      form({ enrollmentId: "enr_1", pauseReason: "x".repeat(501) }),
    );
    expect(result).toEqual({
      error: "Keep the pause reason to 500 characters or fewer.",
    });
  });
});

describe("sendInvoiceReminderBulkAction validation", () => {
  it("asks for a selection when the list is empty", async () => {
    expect(await sendInvoiceReminderBulkAction(undefined, form({}))).toEqual({
      error: "Select at least one open invoice.",
    });
  });

  it("uses a distinct validation message for invalid lists", async () => {
    const ids = Array.from({ length: 201 }, (_, index) => `inv_${index}`);
    expect(
      await sendInvoiceReminderBulkAction(undefined, form({}, ids)),
    ).toEqual({ error: "Choose between 1 and 200 valid invoices." });
  });
});
