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
import { createInvoice, enrollStudent } from "@/lib/db/memberships";
import { getMembershipsSettings } from "@/lib/settings";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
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

const STAGES: TrialStageValue[] = [
  "NEW",
  "CONTACTED",
  "FIRST_CLASS",
  "CONVERTED",
  "LOST",
];

// Plain form action (stage dropdown per pipeline row) — revalidatePath is
// allowed and expected here.
export async function setTrialStageAction(formData: FormData): Promise<void> {
  const user = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const studentId = getField(formData, "studentId");
  const stage = getField(formData, "stage") as TrialStageValue;

  if (!STAGES.includes(stage)) {
    return;
  }

  const current = await prisma.student.findUnique({
    where: { id: studentId },
    select: { trialStage: true },
  });
  if (!current?.trialStage || !canTransition(current.trialStage, stage)) {
    return;
  }

  await setTrialStage(studentId, stage);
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
  const plan =
    canBill && planId.length > 0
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
  const usePlan = Boolean(plan && plan.isActive);
  const createInvoiceNow = Boolean(
    canBill && usePlan && createFirstInvoice && plan,
  );
  const startDate = usePlan
    ? parseCalendarDateUtc(getField(formData, "startDate"))
    : null;
  if (usePlan && !startDate) {
    return { ok: false, message: translate("invalidDate") };
  }

  let result: ConvertTrialResult = {
    studentId,
    studentStatus: "ACTIVE",
    trialStage: "CONVERTED",
    enrollment: null,
    invoice: null,
  };

  if (usePlan && plan && startDate) {
    try {
      const settings = await getMembershipsSettings();
      const period = plan.billingPeriod ?? "MONTHLY";
      const nextCycleDate =
        plan.planType === "RECURRING"
          ? advanceBillingCycle(startDate, period)
          : null;
      const enrollments = await enrollStudent({
        studentId,
        planId,
        startDate,
        nextInvoiceDate: createInvoiceNow ? nextCycleDate : undefined,
      });
      if (enrollments.outcome === "created") {
        await logAudit(
          user.id,
          AUDIT_ACTIONS.CREATE_ENROLLMENT,
          "Enrollment",
          studentId,
        );
      }
      result = {
        ...result,
        enrollment: { planName: plan.name, status: "ACTIVE" },
      };
      if (createInvoiceNow && enrollments.outcome === "created") {
        const enrollment = await prisma.enrollment.findFirst({
          where: { studentId, planId, status: "ACTIVE" },
          select: { id: true },
          orderBy: { startDate: "desc" },
        });
        const invoice = await createInvoice({
          studentId,
          planId,
          enrollmentId: enrollment?.id,
          issueDate: startDate,
          dueDate: addBillingDays(startDate, settings.invoiceDueDays),
          notes: "First invoice — created on trial conversion.",
          createdById: user.id,
        });
        await logAudit(
          user.id,
          AUDIT_ACTIONS.CREATE_INVOICE,
          "Invoice",
          invoice.id,
        );
        const taxCents = Math.round(
          plan.priceCents * (settings.taxRatePercent / 100),
        );
        result = {
          ...result,
          invoice: {
            id: invoice.id,
            number: invoice.number,
            totalCents: plan.priceCents + taxCents,
            status: invoice.status,
          },
        };
      }
    } catch {
      await setTrialStage(studentId, "CONVERTED");
      await logAudit(
        user.id,
        AUDIT_ACTIONS.UPDATE_TRIAL_STAGE,
        "Student",
        studentId,
        { from: current.trialStage, to: "CONVERTED" },
      );
      return {
        ok: false,
        message: translate("partial"),
      };
    }
  }

  await setTrialStage(studentId, "CONVERTED");
  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_TRIAL_STAGE,
    "Student",
    studentId,
    { from: current.trialStage, to: "CONVERTED" },
  );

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
