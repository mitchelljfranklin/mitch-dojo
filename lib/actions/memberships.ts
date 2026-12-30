"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { calendarDateUtcStart } from "@/lib/calendar-date";

import { requirePermission, getCurrentUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  createMembershipPlan,
  deleteMembershipPlan,
  enrollStudent,
  endEnrollment,
  generateDueInvoices,
  listMembershipPlans,
  pauseEnrollment,
  recordBulkPayments,
  recordPayment,
  resumeEnrollment,
  setMembershipPlanActive,
  startOfToday,
  updateMembershipPlan,
  voidInvoice,
  createInvoice,
  deletePayment,
} from "@/lib/db/memberships";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { sendManualPaymentReminder } from "@/lib/email/payment-reminder";
import { rateLimit } from "@/lib/rate-limit";
import { getMembershipsSettings } from "@/lib/settings";
import { prisma } from "@/lib/prisma";
import { parseIdParam } from "@/lib/query-params";
import {
  isPrismaForeignKeyError,
  isPrismaNotFoundError,
} from "@/lib/prisma-errors";
import { getField, isValidIsoDateString } from "@/lib/utils";

const PAUSE_REASON_MAX_LENGTH = 500;
import { parseCsvWithHeaders } from "@/lib/csv-parser";
import { findStudentForImport } from "@/lib/db/students";
import {
  buildImportPreview,
  buildImportSummary,
  type ImportCommitState,
  type ImportPreviewRow,
  type ImportPreviewState,
} from "@/lib/imports/review";
import {
  bulkInvoiceReminderSchema,
  bulkPaymentSchema,
  enrollmentCsvRowSchema,
  enrollmentSchema,
  invoiceReminderSchema,
  invoiceSchema,
  membershipPlanSchema,
  paymentSchema,
  type PaymentMethod,
} from "@/lib/schemas/membership";

export type MembershipActionState =
  | { error: string; fieldErrors?: Record<string, string> }
  | { ok: true; message: string }
  | undefined;

function isUniqueNameError(error: unknown): boolean {
  return error instanceof Error && error.message.includes("Unique constraint");
}

// --------------- plans ---------------

function parsePlanInput(formData: FormData) {
  return membershipPlanSchema.safeParse({
    name: getField(formData, "name"),
    description: getField(formData, "description") ?? "",
    planType: getField(formData, "planType") ?? "RECURRING",
    billingPeriod: getField(formData, "billingPeriod") || undefined,
    price: getField(formData, "price"),
    chargeOnlyWithAttendance:
      getField(formData, "chargeOnlyWithAttendance") === "on",
    isActive: getField(formData, "isActive") === "on",
  });
}

function planValidationError(
  issues: { path: readonly PropertyKey[]; message: string }[],
  translate: (key: string) => string,
): { error: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const field = String(issue.path[0] ?? "form");
    if (field in fieldErrors) continue;
    const key =
      field === "name"
        ? issue.message.includes("80")
          ? "errors.nameTooLong"
          : "errors.nameRequired"
        : field === "description"
          ? "errors.descriptionTooLong"
          : field === "billingPeriod"
            ? "errors.billingPeriodRequired"
            : field === "price"
              ? "errors.priceInvalid"
              : "errors.invalid";
    fieldErrors[field] = translate(key);
  }
  const first = Object.values(fieldErrors)[0] ?? translate("errors.invalid");
  return { error: first, fieldErrors };
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function createMembershipPlanAction(
  previousState: MembershipActionState,
  formData: FormData,
): Promise<MembershipActionState> {
  await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships");

  const parsed = parsePlanInput(formData);
  if (!parsed.success) {
    return planValidationError(parsed.error.issues, translate);
  }

  let plan: Awaited<ReturnType<typeof createMembershipPlan>>;
  try {
    plan = await createMembershipPlan({
      name: parsed.data.name,
      description:
        parsed.data.description.length > 0 ? parsed.data.description : null,
      planType: parsed.data.planType,
      billingPeriod:
        parsed.data.planType === "RECURRING"
          ? (parsed.data.billingPeriod ?? null)
          : null,
      priceCents: parsed.data.price,
      chargeOnlyWithAttendance: parsed.data.chargeOnlyWithAttendance,
      isActive: parsed.data.isActive,
    });
  } catch (error: unknown) {
    if (isUniqueNameError(error)) {
      const duplicate = translate("errors.duplicate");
      return { error: duplicate, fieldErrors: { name: duplicate } };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.CREATE_MEMBERSHIP_PLAN,
      "MembershipPlan",
      plan.id,
      { name: plan.name ?? parsed.data.name },
    );
  }
  return { ok: true, message: translate("plan.created") };
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function updateMembershipPlanAction(
  previousState: MembershipActionState,
  formData: FormData,
): Promise<MembershipActionState> {
  await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships");
  const planId = getField(formData, "planId");

  const parsed = parsePlanInput(formData);
  if (!parsed.success) {
    return planValidationError(parsed.error.issues, translate);
  }

  try {
    await updateMembershipPlan(planId, {
      name: parsed.data.name,
      description:
        parsed.data.description.length > 0 ? parsed.data.description : null,
      planType: parsed.data.planType,
      billingPeriod:
        parsed.data.planType === "RECURRING"
          ? (parsed.data.billingPeriod ?? null)
          : null,
      priceCents: parsed.data.price,
      chargeOnlyWithAttendance: parsed.data.chargeOnlyWithAttendance,
      isActive: parsed.data.isActive,
    });
  } catch (error: unknown) {
    if (isUniqueNameError(error)) {
      const duplicate = translate("errors.duplicate");
      return { error: duplicate, fieldErrors: { name: duplicate } };
    }
    if (isPrismaNotFoundError(error)) {
      return { error: translate("errors.invalid") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_MEMBERSHIP_PLAN,
      "MembershipPlan",
      planId,
      { isActive: parsed.data.isActive, name: parsed.data.name },
    );
  }
  return { ok: true, message: translate("plan.updated") };
}

export async function toggleMembershipPlanActiveAction(formData: FormData) {
  await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const planId = getField(formData, "planId");
  const isActive = getField(formData, "isActive") === "true";
  const plan = await prisma.membershipPlan.findUnique({
    where: { id: planId },
    select: { name: true },
  });

  if (!plan) return;
  try {
    await setMembershipPlanActive(planId, isActive);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) return;
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_MEMBERSHIP_PLAN,
      "MembershipPlan",
      planId,
      { isActive, ...(plan?.name ? { name: plan.name } : {}) },
    );
  }
  revalidatePath("/memberships");
}

export async function deleteMembershipPlanAction(formData: FormData) {
  await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships");
  const planId = getField(formData, "planId");
  const plan = await prisma.membershipPlan.findUnique({
    where: { id: planId },
    select: { name: true },
  });

  try {
    await deleteMembershipPlan(planId);
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes("enrollments")) {
      redirect(
        `/memberships?planError=${encodeURIComponent(
          translate("errors.hasEnrollments"),
        )}`,
      );
    }
    if (
      isPrismaForeignKeyError(error) ||
      (error instanceof Error && /foreign key constraint/i.test(error.message))
    ) {
      redirect(
        `/memberships?planError=${encodeURIComponent(
          translate("errors.hasEnrollments"),
        )}`,
      );
    }
    if (isPrismaNotFoundError(error)) {
      redirect(
        `/memberships?planError=${encodeURIComponent(
          translate("errors.invalid"),
        )}`,
      );
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.DELETE_MEMBERSHIP_PLAN,
      "MembershipPlan",
      planId,
      plan?.name ? { name: plan.name } : undefined,
    );
  }
  revalidatePath("/memberships");
}

// --------------- enrollments ---------------

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function enrollStudentAction(
  previousState: MembershipActionState,
  formData: FormData,
): Promise<MembershipActionState> {
  await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Students.enroll");

  const parsed = enrollmentSchema.safeParse({
    studentId: getField(formData, "studentId"),
    planId: getField(formData, "planId"),
    startDate: getField(formData, "startDate"),
  });
  if (!parsed.success) {
    return { error: translate("invalid") };
  }

  let outcome: "created" | "already_enrolled";
  let enrollmentId: string | undefined;
  let planName: string | undefined;
  try {
    const result = await enrollStudent({
      studentId: parsed.data.studentId,
      planId: parsed.data.planId,
      startDate: calendarDateUtcStart(parsed.data.startDate),
    });
    outcome = result.outcome;
    if (result.outcome === "created") {
      enrollmentId = result.enrollmentId;
      planName = result.planName;
    }
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes("no longer exists")) {
      return { error: translate("missingPlan") };
    }
    if (error instanceof Error && error.message.includes("Student not found")) {
      return { error: translate("invalid") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user && outcome === "created") {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.CREATE_ENROLLMENT,
      "Enrollment",
      enrollmentId ?? parsed.data.planId,
      {
        studentId: parsed.data.studentId,
        planId: parsed.data.planId,
        ...(planName ? { planName } : {}),
      },
    );
  }

  return outcome === "created"
    ? { ok: true, message: translate("created") }
    : { ok: true, message: translate("already") };
}

export async function endEnrollmentAction(formData: FormData) {
  await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const enrollmentId = getField(formData, "enrollmentId");

  try {
    await endEnrollment(enrollmentId, startOfToday());
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes("not found")) {
      redirect("/students");
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.END_ENROLLMENT,
      "Enrollment",
      enrollmentId,
    );
  }
  revalidatePath("/students");
  revalidatePath("/memberships/invoices");
}

export type PauseEnrollmentState =
  { ok: true; message: string } | { error: string } | undefined;

export async function pauseEnrollmentAction(
  _previousState: PauseEnrollmentState,
  formData: FormData,
): Promise<PauseEnrollmentState> {
  await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Students.pause");
  const enrollmentId = getField(formData, "enrollmentId");
  const reason = getField(formData, "pauseReason").trim();
  const resumeAtRaw = getField(formData, "resumeAt").trim();

  if (!enrollmentId) {
    return { error: translate("error") };
  }
  if (reason.length > PAUSE_REASON_MAX_LENGTH) {
    return { error: translate("reasonTooLong") };
  }
  if (resumeAtRaw && !isValidIsoDateString(resumeAtRaw)) {
    return { error: translate("error") };
  }
  const resumeAt = resumeAtRaw ? calendarDateUtcStart(resumeAtRaw) : null;

  try {
    await pauseEnrollment(enrollmentId, {
      reason: reason.length > 0 ? reason : null,
      resumeAt,
    });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.message.includes("not found") ||
        error.message.includes("active enrollments"))
    ) {
      return { error: translate("error") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.PAUSE_ENROLLMENT,
      "Enrollment",
      enrollmentId,
      { resumeAt: resumeAtRaw || null },
    );
  }
  return { ok: true, message: translate("success") };
}

export async function resumeEnrollmentAction(formData: FormData) {
  await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const enrollmentId = getField(formData, "enrollmentId");
  const studentId = getField(formData, "studentId");

  try {
    await resumeEnrollment(enrollmentId, new Date());
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.message.includes("not found") ||
        error.message.includes("paused enrollments") ||
        error.message.includes("active enrollment"))
    ) {
      if (studentId) {
        revalidatePath(`/students/${studentId}`);
      }
      return;
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.RESUME_ENROLLMENT,
      "Enrollment",
      enrollmentId,
    );
  }
  revalidatePath(`/students/${studentId}`);
}

// --------------- invoices ---------------

function invoiceIssueMessage(
  issue: { path: readonly PropertyKey[]; message: string },
  translate: (key: string) => string,
): { field: string; message: string } {
  const [first, second, third] = issue.path;
  if (first === "items") {
    if (typeof second === "number" && typeof third === "string") {
      const key =
        third === "description"
          ? issue.message.includes("200")
            ? "itemDescriptionTooLong"
            : "itemDescriptionRequired"
          : third === "quantity"
            ? "quantityInvalid"
            : "priceInvalid";
      return { field: `items.${second}.${third}`, message: translate(key) };
    }
    return {
      field: "items",
      message: issue.message.includes("too large")
        ? translate("amountTooLarge")
        : issue.message.includes("50")
          ? translate("tooManyItems")
          : translate("itemsRequired"),
    };
  }
  if (first === "studentId") {
    return { field: "studentId", message: translate("studentRequired") };
  }
  if (first === "issueDate") {
    return { field: "issueDate", message: translate("issueInvalid") };
  }
  if (first === "dueDate") {
    return {
      field: "dueDate",
      message: issue.message.includes("before")
        ? translate("dueBeforeIssue")
        : translate("dueInvalid"),
    };
  }
  if (first === "notes") {
    return { field: "notes", message: translate("notesTooLong") };
  }
  return { field: String(first ?? "form"), message: translate("invalid") };
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function createInvoiceAction(
  previousState: MembershipActionState,
  formData: FormData,
): Promise<MembershipActionState> {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships.invoices.new");

  const descriptions = formData.getAll("itemDescription").map(String);
  const quantities = formData.getAll("itemQuantity").map(String);
  const prices = formData.getAll("itemUnitPrice").map(String);
  const items = descriptions.map((description, index) => ({
    description,
    quantity: quantities[index] ?? "1",
    unitPrice: prices[index] ?? "",
  }));
  const planRaw = getField(formData, "planId");

  const parsed = invoiceSchema.safeParse({
    studentId: getField(formData, "studentId"),
    planId: planRaw === "NONE" ? "" : planRaw,
    issueDate: getField(formData, "issueDate"),
    dueDate: getField(formData, "dueDate"),
    notes: getField(formData, "notes") ?? "",
    items,
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    let firstMessage = translate("invalid");
    for (const issue of parsed.error.issues) {
      const mapped = invoiceIssueMessage(issue, translate);
      if (!(mapped.field in fieldErrors)) {
        fieldErrors[mapped.field] = mapped.message;
      }
      if (firstMessage === translate("invalid")) {
        firstMessage = mapped.message;
      }
    }
    return { error: firstMessage, fieldErrors };
  }

  const student = await prisma.student.findUnique({
    where: { id: parsed.data.studentId },
    select: { id: true },
  });
  if (!student) {
    return {
      error: translate("studentMissing"),
      fieldErrors: { studentId: translate("studentMissing") },
    };
  }

  // Optional location: "SCHOOL_WIDE" is the picker's no-location value.
  const locationRaw = getField(formData, "locationId");
  const locationId =
    locationRaw && locationRaw !== "SCHOOL_WIDE" ? locationRaw : null;
  if (locationId) {
    const location = await prisma.location.findUnique({
      where: { id: locationId },
      select: { id: true },
    });
    if (!location) {
      return {
        error: translate("locationMissing"),
        fieldErrors: { locationId: translate("locationMissing") },
      };
    }
  }

  let invoice: Awaited<ReturnType<typeof createInvoice>>;
  try {
    invoice = await createInvoice({
      studentId: parsed.data.studentId,
      planId: parsed.data.planId.length > 0 ? parsed.data.planId : null,
      items: parsed.data.items.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unitPriceCents: item.unitPrice,
      })),
      issueDate: calendarDateUtcStart(parsed.data.issueDate),
      dueDate: calendarDateUtcStart(parsed.data.dueDate),
      notes: parsed.data.notes.length > 0 ? parsed.data.notes : null,
      locationId,
      createdById: user.id,
    });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      error.message.includes("exceeds the supported limit")
    ) {
      return {
        error: translate("amountTooLarge"),
        fieldErrors: { items: translate("amountTooLarge") },
      };
    }
    if (
      (error instanceof Error && error.message.includes("no longer exists")) ||
      isPrismaForeignKeyError(error)
    ) {
      return {
        error: translate("invalid"),
        fieldErrors: { planId: translate("invalid") },
      };
    }
    throw error;
  }

  await logAudit(user.id, AUDIT_ACTIONS.CREATE_INVOICE, "Invoice", invoice.id, {
    number: invoice.number,
    studentId: parsed.data.studentId,
    planId: parsed.data.planId.length > 0 ? parsed.data.planId : null,
    itemCount: parsed.data.items.length,
  });
  return {
    ok: true,
    message: translate("created", { number: invoice.number }),
  };
}

export async function voidInvoiceAction(formData: FormData) {
  await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships.invoices.detail");
  const invoiceId = getField(formData, "invoiceId");

  try {
    await voidInvoice(invoiceId);
  } catch (error: unknown) {
    if (error instanceof Error) {
      const errorKey = error.message.includes("paid invoice")
        ? "voidPaid"
        : error.message.includes("payments recorded")
          ? "voidHasPayments"
          : isPrismaNotFoundError(error)
            ? "invoiceMissing"
            : null;
      if (errorKey) {
        const message = encodeURIComponent(translate(errorKey));
        const safeInvoiceId = parseIdParam(invoiceId);
        redirect(
          errorKey === "invoiceMissing" || !safeInvoiceId
            ? `/memberships/invoices?invoiceError=${message}`
            : `/memberships/invoices/${safeInvoiceId}?invoiceError=${message}`,
        );
      }
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(user.id, AUDIT_ACTIONS.VOID_INVOICE, "Invoice", invoiceId);
  }
  revalidatePath("/memberships/invoices");
  revalidatePath(`/memberships/invoices/${invoiceId}`);
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function recordPaymentAction(
  previousState: MembershipActionState,
  formData: FormData,
): Promise<MembershipActionState> {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships.invoices.record");
  const invoiceId = getField(formData, "invoiceId");

  const methodField = getField(formData, "method") ?? "CASH";
  const referenceField = getField(formData, "reference") ?? "";
  if (referenceField.trim().length > 120) {
    return { error: translate("referenceTooLong") };
  }
  if (methodField === "BANK_TRANSFER" && referenceField.trim().length === 0) {
    return { error: translate("referenceRequired") };
  }
  const parsed = paymentSchema.safeParse({
    amount: getField(formData, "amount"),
    method: methodField,
    paidAt: getField(formData, "paidAt"),
    reference: referenceField,
  });
  if (!parsed.success) {
    return { error: translate("invalid") };
  }

  let payment: Awaited<ReturnType<typeof recordPayment>>;
  try {
    payment = await recordPayment({
      invoiceId,
      amountCents: parsed.data.amount,
      method: parsed.data.method,
      paidAt: calendarDateUtcStart(parsed.data.paidAt),
      reference:
        parsed.data.reference.length > 0 ? parsed.data.reference : null,
      recordedById: user.id,
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      const errorKey = error.message.includes("not found")
        ? "invoiceMissing"
        : error.message.includes("void")
          ? "invoiceVoid"
          : error.message.includes("exceeds")
            ? "exceeds"
            : null;
      if (errorKey) {
        return { error: translate(errorKey) };
      }
    }
    throw error;
  }

  await logAudit(user.id, AUDIT_ACTIONS.RECORD_PAYMENT, "Payment", payment.id, {
    invoiceId,
    amountCents: payment.amountCents,
    method: parsed.data.method,
  });
  return { ok: true, message: translate("recordedPayment") };
}

export async function deletePaymentAction(formData: FormData) {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships.invoices.detail");
  const paymentId = getField(formData, "paymentId");
  const postedInvoiceId = parseIdParam(getField(formData, "invoiceId"));

  let deleted: Awaited<ReturnType<typeof deletePayment>>;
  try {
    deleted = await deletePayment(paymentId);
  } catch (error: unknown) {
    if (error instanceof Error) {
      const errorKey = error.message.includes("Payment not found")
        ? "paymentMissing"
        : error.message.includes("void")
          ? "paymentVoid"
          : error.message.includes("Invoice not found")
            ? "invoiceMissing"
            : null;
      if (errorKey) {
        const message = encodeURIComponent(translate(errorKey));
        redirect(
          errorKey === "invoiceMissing" || !postedInvoiceId
            ? `/memberships/invoices?invoiceError=${message}`
            : `/memberships/invoices/${postedInvoiceId}?invoiceError=${message}`,
        );
      }
    }
    throw error;
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.DELETE_PAYMENT,
    "Payment",
    deleted.paymentId,
    {
      invoiceId: deleted.invoiceId,
      invoiceNumber: deleted.invoiceNumber,
      amountCents: deleted.amountCents,
      method: deleted.method,
      label: `Invoice #${deleted.invoiceNumber} payment`,
    },
  );
  revalidatePath(`/memberships/invoices/${deleted.invoiceId}`);
  revalidatePath("/memberships/invoices");
}

// --------------- invoice generation (manual run) ---------------

// Feeds useActionState — must not revalidatePath (see AGENTS.md). Lets an
// admin trigger the same generation the scheduler runs without waiting for
// the next tick.
export async function generateInvoicesNowAction(
  _previousState: MembershipActionState,
  _formData: FormData,
): Promise<MembershipActionState> {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships");

  const { autoGenerateInvoices, invoiceDueDays } =
    await getMembershipsSettings();
  if (!autoGenerateInvoices) {
    return { error: translate("generate.disabled") };
  }

  const { generated, skipped } = await generateDueInvoices(
    new Date(),
    invoiceDueDays,
  );
  await logAudit(
    user.id,
    AUDIT_ACTIONS.GENERATE_INVOICES,
    "Invoice",
    undefined,
    {
      generated,
      skipped,
      reason: skipped > 0 ? "no attendance (gated plans)" : null,
      operational: "generatedInvoices",
    },
  );

  if (generated === 0 && skipped === 0) {
    return { ok: true, message: translate("generate.nothing") };
  }
  if (generated > 0 && skipped > 0) {
    return {
      ok: true,
      message: translate("generate.generatedAndSkipped", {
        generated,
        skipped,
      }),
    };
  }
  if (generated > 0) {
    return {
      ok: true,
      message: translate("generate.generatedOnly", { count: generated }),
    };
  }
  return {
    ok: true,
    message: translate("generate.skippedOnly", { count: skipped }),
  };
}

// --------------- enrollment import ---------------

// Bulk-enroll from CSV. The student is matched by email (or first + last
// name) and the plan by exact name; blank start dates default to today.
type EnrollmentParsedRow = {
  rowNumber: number;
  label: string;
  studentId: string;
  planId: string;
  startDate: Date;
};

async function analyzeEnrollmentCsv(
  text: string,
  translate: (key: string, values?: Record<string, string | number>) => string,
  translateCommon: (key: string) => string,
) {
  const rows = parseCsvWithHeaders(text);
  if (rows.length === 0) {
    return { empty: true as const, preview: null, validRows: [] };
  }
  const plans = await listMembershipPlans();
  const planByName = new Map(
    plans.map((plan) => [plan.name.toLowerCase(), plan]),
  );
  const today = startOfToday();
  const previewRows: ImportPreviewRow[] = [];
  const candidates: EnrollmentParsedRow[] = [];

  for (let index = 0; index < rows.length; index++) {
    const raw = rows[index];
    const rowNumber = index + 2;
    const parsed = enrollmentCsvRowSchema.safeParse({
      email: raw.email ?? "",
      firstName: raw.firstname ?? raw.firstName ?? "",
      lastName: raw.lastname ?? raw.lastName ?? "",
      plan: raw.plan ?? raw.planname ?? raw.planName ?? "",
      startDate: raw.startdate ?? raw.startDate ?? "",
    });
    const rawName = [
      raw.firstname ?? raw.firstName,
      raw.lastname ?? raw.lastName,
    ]
      .filter(Boolean)
      .join(" ");
    const label = [
      raw.email || rawName,
      raw.plan ?? raw.planname ?? raw.planName ?? "",
      raw.startdate ?? raw.startDate ?? "",
    ]
      .filter(Boolean)
      .join(" · ");
    if (!parsed.success) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [translate("invalidRow", { row: rowNumber })],
      });
      continue;
    }

    const plan = planByName.get(parsed.data.plan.toLowerCase());
    if (!plan) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [
          translate("unknownPlan", {
            row: rowNumber,
            plan: parsed.data.plan,
          }),
        ],
      });
      continue;
    }
    if (!plan.isActive) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [
          translate("inactivePlan", {
            row: rowNumber,
            plan: parsed.data.plan,
          }),
        ],
      });
      continue;
    }

    const match = await findStudentForImport({
      email: parsed.data.email || undefined,
      firstName: parsed.data.firstName || undefined,
      lastName: parsed.data.lastName || undefined,
    });
    if (match.status !== "found") {
      const errorKey =
        match.status === "ambiguous" ? "studentAmbiguous" : "studentNotFound";
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [translate(errorKey, { row: rowNumber })],
      });
      continue;
    }

    if (parsed.data.startDate && !isValidIsoDateString(parsed.data.startDate)) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [translate("invalidDate", { row: rowNumber })],
      });
      continue;
    }
    const startDate = parsed.data.startDate
      ? calendarDateUtcStart(parsed.data.startDate)
      : today;
    candidates.push({
      rowNumber,
      label,
      studentId: match.studentId,
      planId: plan.id,
      startDate,
    });
  }

  const existingEnrollments =
    candidates.length > 0
      ? await prisma.enrollment.findMany({
          where: {
            status: "ACTIVE",
            studentId: {
              in: [...new Set(candidates.map((row) => row.studentId))],
            },
            planId: { in: [...new Set(candidates.map((row) => row.planId))] },
          },
          select: { studentId: true, planId: true },
        })
      : [];
  const existingKeys = new Set(
    existingEnrollments.map((row) => `${row.studentId}|${row.planId}`),
  );
  const seenKeys = new Set<string>();
  const validRows: EnrollmentParsedRow[] = [];
  for (const row of candidates) {
    const key = `${row.studentId}|${row.planId}`;
    if (existingKeys.has(key) || seenKeys.has(key)) {
      previewRows.push({
        rowNumber: row.rowNumber,
        label: row.label,
        status: "duplicate",
        messages: [translateCommon("duplicateMessage")],
      });
      continue;
    }
    seenKeys.add(key);
    previewRows.push({
      rowNumber: row.rowNumber,
      label: row.label,
      status: "valid",
      messages: [],
    });
    validRows.push(row);
  }
  previewRows.sort((a, b) => a.rowNumber - b.rowNumber);
  return {
    empty: false as const,
    preview: buildImportPreview(previewRows),
    validRows,
  };
}

export async function previewEnrollmentsImportAction(
  _previousState: ImportPreviewState,
  formData: FormData,
): Promise<ImportPreviewState> {
  await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships.import");
  const translateCommon = await getTranslations("Common.import");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: translate("missingFile") };
  }
  if (file.size > 1_000_000) {
    return { ok: false, error: translate("tooLarge") };
  }
  const analysis = await analyzeEnrollmentCsv(
    await file.text(),
    translate,
    translateCommon,
  );
  if (analysis.empty || !analysis.preview) {
    return { ok: false, error: translate("noRows") };
  }
  return { ok: true, preview: analysis.preview };
}

export async function commitEnrollmentsImportAction(
  _previousState: ImportCommitState,
  formData: FormData,
): Promise<ImportCommitState> {
  const actor = await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships.import");
  const translateCommon = await getTranslations("Common.import");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: translate("missingFile") };
  }
  if (file.size > 1_000_000) {
    return { ok: false, error: translate("tooLarge") };
  }
  const analysis = await analyzeEnrollmentCsv(
    await file.text(),
    translate,
    translateCommon,
  );
  if (analysis.empty || !analysis.preview) {
    return { ok: false, error: translate("noRows") };
  }
  if (analysis.validRows.length === 0) {
    return {
      ok: false,
      error: translate("problems", {
        summary: translate("summary", { created: 0, skipped: 0 }),
        count: analysis.preview.errors,
        preview: analysis.preview.errorMessages.join(" "),
      }),
    };
  }

  let created = 0;
  let skipped = 0;
  let failedRowNumber: number | null = null;
  const rowsToEnroll = [...analysis.validRows].sort(
    (left, right) =>
      left.studentId.localeCompare(right.studentId) ||
      left.planId.localeCompare(right.planId),
  );
  try {
    await prisma.$transaction(
      async (tx) => {
        for (const row of rowsToEnroll) {
          let result;
          try {
            result = await enrollStudent(
              {
                studentId: row.studentId,
                planId: row.planId,
                startDate: row.startDate,
              },
              tx,
            );
          } catch (error: unknown) {
            failedRowNumber = row.rowNumber;
            throw error;
          }
          if (result.outcome === "created") created++;
          else skipped++;
        }
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  } catch {
    if (failedRowNumber === null) {
      return { ok: false, error: translateCommon("importFailed") };
    }
    return {
      ok: false,
      error: translate("problems", {
        summary: translate("summary", { created: 0, skipped: 0 }),
        count: 1,
        preview: translate("enrollFailed", { row: failedRowNumber }),
      }),
    };
  }

  const summary = buildImportSummary({
    created,
    duplicates: analysis.preview.duplicates + skipped,
    failed: analysis.preview.errors,
    errors: analysis.preview.errorMessages,
  });

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.IMPORT_ENROLLMENT,
    "Enrollment",
    undefined,
    { created, skipped: summary.skipped, failed: summary.failed },
  );

  return {
    ok: true,
    message: translate("summary", {
      created,
      skipped,
    }),
    summary,
  };
}

// --------------- bulk payment recording ---------------

// Records the full outstanding balance of each selected OPEN invoice with one
// shared method/date — for "a batch of members paid their fees in cash".
export async function recordBulkPaymentsAction(
  _previousState: MembershipActionState,
  formData: FormData,
): Promise<MembershipActionState> {
  const actor = await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships.invoices.bulk");

  const parsed = bulkPaymentSchema.safeParse({
    invoiceIds: formData.getAll("invoiceIds").map(String).filter(Boolean),
    method: getField(formData, "method"),
    paidAt: getField(formData, "paidAt"),
    reference: getField(formData, "reference") ?? "",
  });
  if (!parsed.success) {
    const methodIssue = parsed.error.issues.some(
      (issue) => issue.path[0] === "method",
    );
    const dateIssue = parsed.error.issues.some(
      (issue) => issue.path[0] === "paidAt",
    );
    const referenceIssue = parsed.error.issues.some(
      (issue) => issue.path[0] === "reference",
    );
    if (methodIssue) return { error: translate("invalidMethod") };
    if (dateIssue) return { error: translate("invalidDate") };
    if (referenceIssue) {
      const referenceRequired = parsed.error.issues.some(
        (issue) =>
          issue.path[0] === "reference" && issue.message.includes("required"),
      );
      return {
        error: translate(
          referenceRequired ? "referenceRequired" : "referenceTooLong",
        ),
      };
    }
    const emptySelection = parsed.error.issues.some(
      (issue) =>
        issue.path.length === 1 &&
        issue.path[0] === "invoiceIds" &&
        issue.code === "too_small",
    );
    return {
      error: translate(emptySelection ? "selectOne" : "invalidSelection"),
    };
  }

  const method = parsed.data.method as PaymentMethod;
  const paidAt = calendarDateUtcStart(parsed.data.paidAt);
  const reference =
    parsed.data.reference.length > 0 ? parsed.data.reference : null;

  const result = await recordBulkPayments({
    invoiceIds: [...new Set(parsed.data.invoiceIds)],
    method,
    paidAt,
    reference,
    recordedById: actor.id,
  });

  for (const payment of result.recordedPayments) {
    await logAudit(
      actor.id,
      AUDIT_ACTIONS.RECORD_PAYMENT,
      "Payment",
      payment.paymentId,
      {
        invoiceId: payment.invoiceId,
        amountCents: payment.amountCents,
        method,
        bulk: true,
      },
    );
  }

  if (result.recorded === 0) {
    return { error: translate("nothing") };
  }
  return {
    ok: true,
    message: translate("recorded", {
      recorded: result.recorded,
      skipped: result.skipped,
    }),
  };
}

// --------------- manual payment reminders ---------------

function reminderErrorMessageKey(outcome: string): string {
  switch (outcome) {
    case "not_found":
      return "notFound";
    case "not_open":
      return "notOpen";
    case "no_balance":
      return "noBalance";
    case "no_recipient":
      return "noRecipient";
    case "smtp_not_configured":
      return "smtpNotConfigured";
    default:
      return "failed";
  }
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function sendInvoiceReminderAction(
  _previousState: MembershipActionState,
  formData: FormData,
): Promise<MembershipActionState> {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships.invoices.reminder");
  const parsed = invoiceReminderSchema.safeParse({
    invoiceId: getField(formData, "invoiceId"),
  });
  if (!parsed.success) {
    return { error: translate("invalid") };
  }
  if (!rateLimit("manual-payment-reminder", parsed.data.invoiceId, 1)) {
    return { error: translate("rateLimited") };
  }

  const result = await sendManualPaymentReminder(parsed.data.invoiceId, {
    sentById: user.id,
  });
  if (result.outcome === "sent" || result.outcome === "failed") {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.SEND_PAYMENT_REMINDER,
      "Invoice",
      parsed.data.invoiceId,
      { manual: true, outcome: result.outcome },
    );
  }

  if (result.outcome === "sent") {
    return { ok: true, message: translate("sent") };
  }
  return { error: translate(reminderErrorMessageKey(result.outcome)) };
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function sendInvoiceReminderBulkAction(
  _previousState: MembershipActionState,
  formData: FormData,
): Promise<MembershipActionState> {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Memberships.invoices.reminder");
  const parsed = bulkInvoiceReminderSchema.safeParse({
    invoiceIds: formData.getAll("invoiceIds").map(String).filter(Boolean),
  });
  if (!parsed.success) {
    const emptySelection = parsed.error.issues.some(
      (issue) =>
        issue.path.length === 1 &&
        issue.path[0] === "invoiceIds" &&
        issue.code === "too_small",
    );
    return { error: translate(emptySelection ? "selectOne" : "invalidBulk") };
  }

  const uniqueIds = [...new Set(parsed.data.invoiceIds)];
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  let smtpBlocked = false;

  for (let index = 0; index < uniqueIds.length; index++) {
    const invoiceId = uniqueIds[index];
    if (!rateLimit("manual-payment-reminder", invoiceId, 1)) {
      skipped++;
      continue;
    }
    const result = await sendManualPaymentReminder(invoiceId, {
      sentById: user.id,
    });
    if (result.outcome === "sent" || result.outcome === "failed") {
      await logAudit(
        user.id,
        AUDIT_ACTIONS.SEND_PAYMENT_REMINDER,
        "Invoice",
        invoiceId,
        { manual: true, bulk: true, outcome: result.outcome },
      );
    }
    if (result.outcome === "sent") {
      sent++;
    } else if (result.outcome === "failed") {
      failed++;
    } else if (result.outcome === "smtp_not_configured") {
      smtpBlocked = true;
      skipped += uniqueIds.length - index - 1;
      break;
    } else {
      skipped++;
    }
  }

  if (smtpBlocked) {
    return { error: translate("smtpNotConfigured") };
  }
  if (sent === 0) {
    if (failed > 0) return { error: translate("failed") };
    return { error: translate("bulkNone", { count: skipped }) };
  }
  return {
    ok: true,
    message: translate("bulkSent", { sent, skipped, failed }),
  };
}
