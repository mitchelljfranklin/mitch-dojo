import { z } from "zod";

import {
  EMAIL_MAX_LENGTH,
  ID_MAX_LENGTH,
  NAME_MAX_LENGTH,
} from "@/lib/schemas/limits";
import { isValidIsoDateString } from "@/lib/utils";

const isoDate = z
  .string()
  .trim()
  .refine(isValidIsoDateString, { message: "invalidDate" });

// Postgres INTEGER columns (subtotal/tax/total snapshots) top out at 2^31-1.
// With tax up to 100%, bounding the subtotal at half that keeps subtotal,
// tax and total all inside the 32-bit range.
export const MAX_INVOICE_INT_CENTS = 2_147_483_647;
export const MAX_INVOICE_SUBTOTAL_CENTS = 1_073_741_823;

export const BILLING_PERIODS = [
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "YEARLY",
] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];

export const BILLING_PERIOD_LABELS: Record<BillingPeriod, string> = {
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  YEARLY: "Yearly",
};

export const PAYMENT_METHODS = [
  "CASH",
  "BANK_TRANSFER",
  "CARD_TERMINAL",
  "OTHER",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash",
  BANK_TRANSFER: "Bank transfer",
  CARD_TERMINAL: "Card terminal",
  OTHER: "Other",
};

// Price is entered in major units in the UI (e.g. "89.50") and stored as
// integer cents.
export const priceInputSchema = z
  .string()
  .trim()
  .min(1, "Price is required")
  .regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter a price like 89.50")
  .transform((value) => Math.round(Number(value) * 100))
  .refine((cents) => cents >= 0 && cents <= 99_999_999, {
    message: "Price is out of range",
  });

export const membershipPlanSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(80),
    description: z.string().trim().max(500).optional().default(""),
    planType: z.enum(["RECURRING", "ITEM"]),
    billingPeriod: z.enum(BILLING_PERIODS).optional(),
    price: priceInputSchema,
    // Recurring invoices generate only when the member trained since the
    // last invoice (unchecked = charge every cycle regardless).
    chargeOnlyWithAttendance: z.boolean().default(false),
    isActive: z.boolean().default(true),
  })
  .refine(
    (plan) => plan.planType === "ITEM" || plan.billingPeriod !== undefined,
    { message: "Choose a billing period", path: ["billingPeriod"] },
  );

export type MembershipPlanInput = z.infer<typeof membershipPlanSchema>;

export const enrollmentSchema = z.object({
  studentId: z.string().min(1, "Choose a student").max(ID_MAX_LENGTH),
  planId: z.string().min(1, "Choose a plan").max(ID_MAX_LENGTH),
  startDate: isoDate,
});

export type EnrollmentInput = z.infer<typeof enrollmentSchema>;

export const invoiceLineItemSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, "Enter an item description")
    .max(200, "Keep the description to 200 characters or fewer"),
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(999, "Quantity must be 999 or fewer"),
  unitPrice: priceInputSchema.refine((cents) => cents > 0, {
    message: "Unit price must be greater than zero",
  }),
});

export type InvoiceLineItemInput = z.infer<typeof invoiceLineItemSchema>;

export const invoiceSchema = z
  .object({
    studentId: z.string().trim().min(1, "Choose a student").max(ID_MAX_LENGTH),
    planId: z.string().trim().max(ID_MAX_LENGTH).optional().default(""),
    issueDate: isoDate,
    dueDate: isoDate,
    notes: z.string().trim().max(500).optional().default(""),
    items: z
      .array(invoiceLineItemSchema)
      .min(1, "Add at least one line item")
      .max(50, "An invoice can have at most 50 line items"),
  })
  .superRefine((invoice, context) => {
    const subtotalCents = invoice.items.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0,
    );
    if (
      !Number.isSafeInteger(subtotalCents) ||
      subtotalCents > MAX_INVOICE_SUBTOTAL_CENTS
    ) {
      context.addIssue({
        code: "custom",
        message: "Invoice total is too large",
        path: ["items"],
      });
    }
  })
  .refine((invoice) => invoice.dueDate >= invoice.issueDate, {
    message: "Due date cannot be before the issue date",
    path: ["dueDate"],
  });

export type InvoiceInput = z.infer<typeof invoiceSchema>;

function requiresBankTransferReference(payment: {
  method: string;
  reference: string;
}): boolean {
  return (
    payment.method !== "BANK_TRANSFER" || payment.reference.trim().length > 0
  );
}

const BANK_TRANSFER_REFERENCE_MESSAGE =
  "A reference is required for bank transfers";

export const paymentSchema = z
  .object({
    amount: priceInputSchema.refine((cents) => cents > 0, {
      message: "Amount must be greater than zero",
    }),
    method: z.enum(PAYMENT_METHODS),
    paidAt: isoDate,
    reference: z.string().trim().max(120).optional().default(""),
  })
  .refine(requiresBankTransferReference, {
    message: BANK_TRANSFER_REFERENCE_MESSAGE,
    path: ["reference"],
  });

export type PaymentInput = z.infer<typeof paymentSchema>;

export const invoiceReminderSchema = z.object({
  invoiceId: z.string().trim().min(1).max(64),
});

export const bulkInvoiceIdsSchema = z
  .array(z.string().trim().min(1).max(64))
  .min(1)
  .max(200);

export const bulkInvoiceReminderSchema = z.object({
  invoiceIds: bulkInvoiceIdsSchema,
});

export const bulkPaymentSchema = z
  .object({
    invoiceIds: bulkInvoiceIdsSchema,
    method: z.enum(PAYMENT_METHODS),
    paidAt: isoDate,
    reference: z.string().trim().max(120).optional().default(""),
  })
  .refine(requiresBankTransferReference, {
    message: BANK_TRANSFER_REFERENCE_MESSAGE,
    path: ["reference"],
  });

// CSV row for the enrollment import. The student is matched by email (or
// first + last name) and the plan by exact name; the start date defaults to
// today when left blank.
export const enrollmentCsvRowSchema = z.object({
  email: z
    .string()
    .trim()
    .max(EMAIL_MAX_LENGTH)
    .optional()
    .default("")
    .transform((value) => value.toLowerCase()),
  firstName: z.string().trim().max(NAME_MAX_LENGTH).optional().default(""),
  lastName: z.string().trim().max(NAME_MAX_LENGTH).optional().default(""),
  plan: z.string().trim().min(1, "Plan is required").max(80),
  startDate: z.string().trim().max(20).optional().default(""),
});

export type EnrollmentCsvRow = z.infer<typeof enrollmentCsvRowSchema>;
