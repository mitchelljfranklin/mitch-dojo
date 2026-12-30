"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  canTransition,
  setTrialStage,
  type TrialStageValue,
} from "@/lib/db/trials";
import {
  createInvoice,
  enrollStudent,
  isInvoiceNumberConflict,
} from "@/lib/db/memberships";
import { getMembershipsSettings } from "@/lib/settings";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { isPrismaNotFoundError } from "@/lib/prisma-errors";
import { getField } from "@/lib/utils";
import {
  addBillingDays,
  advanceBillingCycle,
  parseCalendarDateUtc,
} from "@/lib/billing-schedule";

export type ConvertTrialResult = {
  studentId: string;
  studentStatus: "ACTIVE";
  trialStage: "CONVERTED";
  enrollment: { planName: string; status: "ACTIVE" } | null;
  invoice: {
    id: string;
    number: number;
    totalCents: number;
    status: string;
  } | null;
};

export type ConvertTrialState =
  | { ok: true; message: string; result: ConvertTrialResult }
  | { ok: false; message: string }
  | undefined;

const DIRECT_STAGES: TrialStageValue[] = [
  "NEW",
  "CONTACTED",
  "FIRST_CLASS",
  "LOST",
];

// Plain form action (stage dropdown and guarded quick transitions per pipeline
// row) — revalidatePath is allowed and expected here. CONVERTED is intentionally
// excluded: conversion must go through convertTrialAction so optional
// enrollment/first invoice creation stays atomic. LOST requires the explicit
// confirmation marker from its dialog.
export async function setTrialStageAction(formData: FormData): Promise<void> {
  const user = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const studentId = getField(formData, "studentId");
  const stage = getField(formData, "stage") as TrialStageValue;

  if (!DIRECT_STAGES.includes(stage)) {
    return;
  }
  if (stage === "LOST" && getField(formData, "confirmed") !== "1") {
    return;
  }

  const current = await prisma.student.findUnique({
    where: { id: studentId },
    select: { trialStage: true },
  });
  if (!current?.trialStage || !canTransition(current.trialStage, stage)) {
    return;
  }

  try {
    await setTrialStage(studentId, stage);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) return;
    throw error;
  }
  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_TRIAL_STAGE,
    "Student",
    studentId,
    { from: current.trialStage, to: stage },
  );
  revalidatePath("/trials");
  revalidatePath(`/students/${studentId}`);
}

// Enriched conversion from the pipeline's convert sheet: flips the trial to
// ACTIVE (audit-logged like the dropdown path) and optionally enrolls the
// new member in a plan and creates their first invoice (both require
// memberships:edit; the sheet hides them without it and the action
// re-checks). State-fed action (useActionState): no revalidatePath — the
// client refreshes via useActionFeedback.
export async function convertTrialAction(
  _previousState: ConvertTrialState,
  formData: FormData,
): Promise<ConvertTrialState> {
  const user = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const translate = await getTranslations("Trials.convert");
  const studentId = getField(formData, "studentId");
  const planId = getField(formData, "planId");
  const createFirstInvoice = getField(formData, "createFirstInvoice") === "on";

  const current = await prisma.student.findUnique({
    where: { id: studentId },
    select: { trialStage: true },
  });
  if (!current?.trialStage || !canTransition(current.trialStage, "CONVERTED")) {
    return { ok: false, message: translate("invalid") };
  }

  const canBill = hasPermission(user.permissions, PERMISSIONS.MEMBERSHIPS_EDIT);
  if (planId.length > 0 && !canBill) {
    return { ok: false, message: translate("planUnavailable") };
  }
  const plan =
    planId.length > 0
      ? await prisma.membershipPlan.findUnique({
          where: { id: planId },
          select: {
            id: true,
            name: true,
            planType: true,
            billingPeriod: true,
            priceCents: true,
            isActive: true,
          },
        })
      : null;
  if (planId.length > 0 && (!plan || !plan.isActive)) {
    return { ok: false, message: translate("planUnavailable") };
  }
  const usePlan = Boolean(plan);
  const createInvoiceNow = Boolean(
    canBill && usePlan && createFirstInvoice && plan,
  );
  const startDate = usePlan
    ? parseCalendarDateUtc(getField(formData, "startDate"))
    : null;
  if (usePlan && !startDate) {
    return { ok: false, message: translate("invalidDate") };
  }

  type ConversionOutcome =
    | { kind: "invalid" }
    | {
        kind: "converted";
        fromStage: string;
        enrollmentName: string | null;
        enrollmentCreated: boolean;
        enrollmentId: string | null;
        invoice: {
          id: string;
          number: number;
          totalCents: number;
          status: string;
        } | null;
      };

  const runConversion = (): Promise<ConversionOutcome> =>
    prisma.$transaction(async (tx): Promise<ConversionOutcome> => {
      // Serialise concurrent conversion submits for the same student.
      await tx.$queryRaw`SELECT "id" FROM "students" WHERE "id" = ${studentId} FOR UPDATE`;
      const lockedStudent = await tx.student.findUnique({
        where: { id: studentId },
        select: { trialStage: true },
      });
      if (
        !lockedStudent?.trialStage ||
        !canTransition(lockedStudent.trialStage, "CONVERTED")
      ) {
        return { kind: "invalid" };
      }

      let enrollmentName: string | null = null;
      let enrollmentCreated = false;
      let enrollmentId: string | null = null;
      let invoice: {
        id: string;
        number: number;
        totalCents: number;
        status: string;
      } | null = null;

      if (usePlan && plan && startDate) {
        const settings = await getMembershipsSettings();
        const period = plan.billingPeriod ?? "MONTHLY";
        const nextCycleDate =
          plan.planType === "RECURRING"
            ? advanceBillingCycle(startDate, period)
            : null;
        const enrollments = await enrollStudent(
          {
            studentId,
            planId,
            startDate,
            nextInvoiceDate: createInvoiceNow ? nextCycleDate : undefined,
            billingAnchorDay:
              plan.planType === "RECURRING" && plan.billingPeriod !== "WEEKLY"
                ? startDate.getUTCDate()
                : null,
          },
          tx,
        );
        enrollmentName = plan.name;
        enrollmentCreated = enrollments.outcome === "created";
        if (enrollments.outcome === "created") {
          enrollmentId = enrollments.enrollmentId;
        }
        if (createInvoiceNow && enrollments.outcome === "created") {
          const enrollment = await tx.enrollment.findFirst({
            where: { studentId, planId, status: "ACTIVE" },
            select: { id: true },
            orderBy: { startDate: "desc" },
          });
          enrollmentId = enrollmentId ?? enrollment?.id ?? null;
          const createdInvoice = await createInvoice(
            {
              studentId,
              planId,
              enrollmentId: enrollmentId ?? undefined,
              issueDate: startDate,
              dueDate: addBillingDays(startDate, settings.invoiceDueDays),
              notes: "First invoice — created on trial conversion.",
              createdById: user.id,
            },
            tx,
          );
          const taxCents = Math.round(
            plan.priceCents * (settings.taxRatePercent / 100),
          );
          invoice = {
            id: createdInvoice.id,
            number: createdInvoice.number,
            totalCents: plan.priceCents + taxCents,
            status: createdInvoice.status,
          };
        }
      }

      await setTrialStage(studentId, "CONVERTED", tx);
      return {
        kind: "converted",
        fromStage: lockedStudent.trialStage,
        enrollmentName,
        enrollmentCreated,
        enrollmentId,
        invoice,
      };
    });

  let outcome: ConversionOutcome | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      outcome = await runConversion();
      break;
    } catch (error: unknown) {
      // Enrollment + invoice + stage flip are one transaction: a unique
      // invoice-number collision retries the whole transaction, and any
      // other failure rolls everything back instead of leaving a partial
      // conversion behind.
      if (isInvoiceNumberConflict(error)) continue;
      if (
        error instanceof Error &&
        error.message.includes("plan no longer exists or is inactive")
      ) {
        return { ok: false, message: translate("planUnavailable") };
      }
      return { ok: false, message: translate("conversionFailed") };
    }
  }
  if (!outcome) {
    return { ok: false, message: translate("conversionFailed") };
  }
  if (outcome.kind === "invalid") {
    return { ok: false, message: translate("invalid") };
  }

  if (outcome.enrollmentCreated && outcome.enrollmentName) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.CREATE_ENROLLMENT,
      "Enrollment",
      outcome.enrollmentId ?? undefined,
      {
        studentId,
        planId,
        planName: outcome.enrollmentName,
      },
    );
  }
  if (outcome.invoice) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.CREATE_INVOICE,
      "Invoice",
      outcome.invoice.id,
      { number: outcome.invoice.number, studentId },
    );
  }
  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_TRIAL_STAGE,
    "Student",
    studentId,
    { from: outcome.fromStage, to: "CONVERTED" },
  );

  const result: ConvertTrialResult = {
    studentId,
    studentStatus: "ACTIVE",
    trialStage: "CONVERTED",
    enrollment: outcome.enrollmentName
      ? { planName: outcome.enrollmentName, status: "ACTIVE" }
      : null,
    invoice: outcome.invoice,
  };

  return {
    ok: true,
    message: result.invoice
      ? translate("convertedInvoiced")
      : result.enrollment
        ? translate("convertedEnrolled")
        : translate("converted"),
    result,
  };
}
