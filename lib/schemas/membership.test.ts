import { describe, expect, it } from "vitest";

import {
  bulkInvoiceReminderSchema,
  bulkPaymentSchema,
  enrollmentCsvRowSchema,
  enrollmentSchema,
  invoiceSchema,
  membershipPlanSchema,
  paymentSchema,
  priceInputSchema,
} from "./membership";

describe("priceInputSchema", () => {
  it("converts major units to integer cents", () => {
    expect(priceInputSchema.parse("89.50")).toBe(8950);
    expect(priceInputSchema.parse("0")).toBe(0);
    expect(priceInputSchema.parse("10.5")).toBe(1050);
  });

  it("rejects malformed prices", () => {
    expect(priceInputSchema.safeParse("").success).toBe(false);
    expect(priceInputSchema.safeParse("abc").success).toBe(false);
    expect(priceInputSchema.safeParse("1.234").success).toBe(false);
    expect(priceInputSchema.safeParse("-5").success).toBe(false);
  });
});

describe("membershipPlanSchema", () => {
  it("requires a billing period for recurring plans", () => {
    const result = membershipPlanSchema.safeParse({
      name: "Monthly training",
      description: "",
      planType: "RECURRING",
      price: "89.50",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain("billing period");
    }
  });

  it("accepts a recurring plan with a billing period", () => {
    const result = membershipPlanSchema.safeParse({
      name: "Monthly training",
      description: "",
      planType: "RECURRING",
      billingPeriod: "MONTHLY",
      price: "89.50",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.price).toBe(8950);
    }
  });

  it("accepts a one-off item without a billing period", () => {
    const result = membershipPlanSchema.safeParse({
      name: "Grading fee",
      description: "",
      planType: "ITEM",
      price: "40",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.billingPeriod).toBeUndefined();
    }
  });
});

describe("paymentSchema", () => {
  it("rejects zero or malformed amounts", () => {
    expect(
      paymentSchema.safeParse({
        amount: "0",
        method: "CASH",
        paidAt: "2026-09-14",
      }).success,
    ).toBe(false);
    expect(
      paymentSchema.safeParse({
        amount: "abc",
        method: "CASH",
        paidAt: "2026-09-14",
      }).success,
    ).toBe(false);
  });

  it("accepts a valid payment", () => {
    const result = paymentSchema.safeParse({
      amount: "50.00",
      method: "BANK_TRANSFER",
      paidAt: "2026-09-14",
      reference: "TRX-1",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.amount).toBe(5000);
      expect(result.data.reference).toBe("TRX-1");
    }
  });
});

describe("bulk payment and reminder schemas", () => {
  const ids = ["inv_1", "inv_2"];

  it("bounds the invoice id list and each id length", () => {
    expect(
      bulkInvoiceReminderSchema.safeParse({ invoiceIds: [] }).success,
    ).toBe(false);
    expect(
      bulkInvoiceReminderSchema.safeParse({
        invoiceIds: Array.from({ length: 201 }, (_, index) => `inv_${index}`),
      }).success,
    ).toBe(false);
    expect(
      bulkInvoiceReminderSchema.safeParse({ invoiceIds: ["x".repeat(65)] })
        .success,
    ).toBe(false);
    expect(
      bulkPaymentSchema.safeParse({
        invoiceIds: ids,
        method: "CASH",
        paidAt: "2026-12-27",
        reference: "",
      }).success,
    ).toBe(true);
  });

  it("requires a reference for bulk bank transfers just like single payments", () => {
    expect(
      bulkPaymentSchema.safeParse({
        invoiceIds: ids,
        method: "BANK_TRANSFER",
        paidAt: "2026-12-27",
        reference: "",
      }).success,
    ).toBe(false);
    expect(
      bulkPaymentSchema.safeParse({
        invoiceIds: ids,
        method: "BANK_TRANSFER",
        paidAt: "2026-12-27",
        reference: "TRF-BULK-1",
      }).success,
    ).toBe(true);
    expect(
      bulkPaymentSchema.safeParse({
        invoiceIds: ids,
        method: "CASH",
        paidAt: "2026-12-27",
        reference: "",
      }).success,
    ).toBe(true);
  });

  it("validates payment method, date and reference length", () => {
    const base = {
      invoiceIds: ids,
      method: "CASH",
      paidAt: "2026-12-27",
      reference: "",
    };
    expect(
      bulkPaymentSchema.safeParse({ ...base, method: "CRYPTO" }).success,
    ).toBe(false);
    expect(
      bulkPaymentSchema.safeParse({ ...base, paidAt: "27/12/2026" }).success,
    ).toBe(false);
    expect(
      bulkPaymentSchema.safeParse({ ...base, reference: "r".repeat(121) })
        .success,
    ).toBe(false);
    expect(
      bulkPaymentSchema.safeParse({ ...base, reference: "r".repeat(120) })
        .success,
    ).toBe(true);
  });
});

describe("date-only fields", () => {
  const impossibleDates = ["2026-02-31", "2026-13-01", "2026-04-31"];

  it.each(impossibleDates)(
    "rejects impossible payment date %s with invalidDate",
    (paidAt) => {
      const single = paymentSchema.safeParse({
        amount: "50.00",
        method: "CASH",
        paidAt,
      });
      expect(single.success).toBe(false);
      if (!single.success) {
        expect(single.error.issues[0]?.message).toBe("invalidDate");
      }

      const bulk = bulkPaymentSchema.safeParse({
        invoiceIds: ["inv_1"],
        method: "CASH",
        paidAt,
      });
      expect(bulk.success).toBe(false);
      if (!bulk.success) {
        expect(bulk.error.issues[0]?.message).toBe("invalidDate");
      }
    },
  );

  it.each(impossibleDates)(
    "rejects impossible invoice due date %s with invalidDate",
    (dueDate) => {
      const result = invoiceSchema.safeParse({
        studentId: "stu_1",
        planId: "plan_1",
        issueDate: "2026-12-01",
        dueDate,
        items: [{ description: "Item", quantity: 1, unitPrice: "10.00" }],
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe("invalidDate");
      }
    },
  );

  it.each(impossibleDates)(
    "rejects impossible enrollment start date %s with invalidDate",
    (startDate) => {
      const result = enrollmentSchema.safeParse({
        studentId: "stu_1",
        planId: "plan_1",
        startDate,
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe("invalidDate");
      }
    },
  );
});

describe("enrollmentCsvRowSchema", () => {
  it("lowercases the email and defaults optional fields", () => {
    const parsed = enrollmentCsvRowSchema.parse({
      email: " Jane@Example.COM ",
      plan: "Adult monthly",
    });
    expect(parsed.email).toBe("jane@example.com");
    expect(parsed.startDate).toBe("");
    expect(parsed.firstName).toBe("");
  });

  it("requires a plan name", () => {
    expect(
      enrollmentCsvRowSchema.safeParse({ email: "a@b.c", plan: "  " }).success,
    ).toBe(false);
  });
});

describe("enrollmentSchema", () => {
  it("accepts a real calendar start date and rejects rolled-over dates", () => {
    expect(
      enrollmentSchema.safeParse({
        studentId: "s1",
        planId: "p1",
        startDate: "2026-12-27",
      }).success,
    ).toBe(true);
    expect(
      enrollmentSchema.safeParse({
        studentId: "s1",
        planId: "p1",
        startDate: "2026-02-31",
      }).success,
    ).toBe(false);
  });
});

describe("payment reference rules", () => {
  it("requires a reference for bank transfers and caps references at 120 characters", () => {
    expect(
      paymentSchema.safeParse({
        amount: "10.00",
        method: "BANK_TRANSFER",
        paidAt: "2026-12-27",
        reference: "",
      }).success,
    ).toBe(false);
    expect(
      paymentSchema.safeParse({
        amount: "10.00",
        method: "BANK_TRANSFER",
        paidAt: "2026-12-27",
        reference: "TRF-1",
      }).success,
    ).toBe(true);
    expect(
      paymentSchema.safeParse({
        amount: "10.00",
        method: "CASH",
        paidAt: "2026-12-27",
        reference: "r".repeat(121),
      }).success,
    ).toBe(false);
  });
});

describe("invoiceSchema", () => {
  const base = {
    studentId: "s1",
    planId: "p1",
    issueDate: "2026-12-27",
    dueDate: "2027-01-10",
    notes: "",
    items: [{ description: "Grading fee", quantity: "1", unitPrice: "65.00" }],
  };

  it("accepts manual line items and converts prices to cents", () => {
    const result = invoiceSchema.safeParse(base);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items[0]).toEqual({
        description: "Grading fee",
        quantity: 1,
        unitPrice: 6500,
      });
    }
  });

  it("rejects subtotals that would overflow a 32-bit integer", () => {
    const tooLarge = invoiceSchema.safeParse({
      ...base,
      items: [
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
    });
    expect(tooLarge.success).toBe(false);
    if (!tooLarge.success) {
      expect(tooLarge.error.issues[0]?.message).toContain("too large");
    }
  });

  it("rejects empty items, bad quantities, zero prices and due before issue", () => {
    expect(invoiceSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(
      invoiceSchema.safeParse({
        ...base,
        items: [{ description: "Fee", quantity: "0", unitPrice: "10" }],
      }).success,
    ).toBe(false);
    expect(
      invoiceSchema.safeParse({
        ...base,
        items: [{ description: "Fee", quantity: "1", unitPrice: "0" }],
      }).success,
    ).toBe(false);
    expect(
      invoiceSchema.safeParse({ ...base, dueDate: "2026-12-01" }).success,
    ).toBe(false);
    expect(
      invoiceSchema.safeParse({
        ...base,
        items: [
          { description: "x".repeat(201), quantity: "1", unitPrice: "10" },
        ],
      }).success,
    ).toBe(false);
  });
});
