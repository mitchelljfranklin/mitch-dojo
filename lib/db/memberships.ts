import { Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { addBillingDays, advanceBillingCycle } from "@/lib/billing-schedule";
import { localCalendarDateUtcStart } from "@/lib/calendar-date";
import { getMembershipsSettings } from "@/lib/settings";
import {
  TRAINED_STATUSES,
  type AttendanceStatusValue,
} from "@/lib/schemas/attendance";
import { MAX_INVOICE_INT_CENTS } from "@/lib/schemas/membership";
import {
  countOverdueDays,
  daysUntilDate,
  estimateMonthlyRecurringCents,
} from "./membership-metrics";

type PlanTypeValue = "RECURRING" | "ITEM";
type BillingPeriodValue = "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
type PaymentMethodValue = "CASH" | "BANK_TRANSFER" | "CARD_TERMINAL" | "OTHER";

// ---- date helpers -------------------------------------------------------

export function startOfToday(now: Date = new Date()): Date {
  return localCalendarDateUtcStart(now);
}

export function addDays(date: Date, days: number): Date {
  return addBillingDays(date, days);
}

// Advances a billing date by one period. Calendar-month arithmetic is used
// for MONTHLY/QUARTERLY/YEARLY with end-of-month clamping (Jan 31 + 1 month
// = Feb 28) so billing lands on the same day-of-month instead of drifting.
export function advanceBillingDate(
  date: Date,
  period: BillingPeriodValue,
  anchorDay?: number | null,
): Date {
  return advanceBillingCycle(date, period, anchorDay);
}

// ---- plans --------------------------------------------------------------

export type MembershipPlanWithCounts = Prisma.MembershipPlanGetPayload<{
  include: { _count: { select: { enrollments: true } } };
}> & {
  activeEnrollmentCount: number;
};

export async function listMembershipPlans(): Promise<
  MembershipPlanWithCounts[]
> {
  const [plans, activeCounts] = await Promise.all([
    prisma.membershipPlan.findMany({
      include: { _count: { select: { enrollments: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    prisma.enrollment.groupBy({
      by: ["planId"],
      where: { status: "ACTIVE" },
      _count: { _all: true },
    }),
  ]);
  const activeByPlan = new Map(
    activeCounts.map((row) => [row.planId, row._count._all]),
  );
  return plans.map((plan) => ({
    ...plan,
    activeEnrollmentCount: activeByPlan.get(plan.id) ?? 0,
  }));
}

export type MembershipProgrammeSummary = {
  estimatedMonthlyRecurringCents: number;
  activeMemberCount: number;
  recurringPlanCount: number;
  pausedHoldCount: number;
  nextResume: { studentName: string; daysUntil: number } | null;
  hasPausedWithoutResume: boolean;
  outstandingCents: number;
  overdueInvoiceCount: number;
};

export async function getMembershipProgrammeSummary(
  now: Date = new Date(),
): Promise<MembershipProgrammeSummary> {
  const today = startOfToday(now);
  const [activeEnrollments, pausedEnrollments, openInvoices] =
    await Promise.all([
      prisma.enrollment.findMany({
        where: {
          status: "ACTIVE",
          plan: { planType: "RECURRING", isActive: true },
        },
        select: {
          studentId: true,
          planId: true,
          plan: { select: { priceCents: true, billingPeriod: true } },
        },
      }),
      prisma.enrollment.findMany({
        where: { status: "PAUSED" },
        select: {
          resumeAt: true,
          student: { select: { firstName: true, lastName: true } },
        },
        orderBy: [{ resumeAt: "asc" }, { createdAt: "asc" }],
      }),
      prisma.invoice.findMany({
        where: { status: "OPEN" },
        select: {
          dueDate: true,
          taxCents: true,
          items: { select: { quantity: true, unitPriceCents: true } },
          payments: { select: { amountCents: true } },
        },
      }),
    ]);

  const activeStudentIds = new Set(
    activeEnrollments.map((enrollment) => enrollment.studentId),
  );
  const activePlanIds = new Set(
    activeEnrollments.map((enrollment) => enrollment.planId),
  );

  const withResume = pausedEnrollments.filter(
    (enrollment) => enrollment.resumeAt !== null,
  );
  const nextResumeEnrollment = withResume[0];
  let nextResume: MembershipProgrammeSummary["nextResume"] = null;
  if (nextResumeEnrollment?.resumeAt) {
    const daysUntil = daysUntilDate(nextResumeEnrollment.resumeAt, today);
    nextResume = {
      studentName: `${nextResumeEnrollment.student.firstName} ${nextResumeEnrollment.student.lastName}`,
      daysUntil,
    };
  }

  let outstandingCents = 0;
  let overdueInvoiceCount = 0;
  for (const invoice of openInvoices) {
    const balanceCents = computeInvoiceFinancials(invoice).balanceCents;
    if (balanceCents <= 0) continue;
    outstandingCents += balanceCents;
    if (invoice.dueDate < today) overdueInvoiceCount += 1;
  }

  return {
    estimatedMonthlyRecurringCents:
      estimateMonthlyRecurringCents(activeEnrollments),
    activeMemberCount: activeStudentIds.size,
    recurringPlanCount: activePlanIds.size,
    pausedHoldCount: pausedEnrollments.length,
    nextResume,
    hasPausedWithoutResume: pausedEnrollments.some(
      (enrollment) => enrollment.resumeAt === null,
    ),
    outstandingCents,
    overdueInvoiceCount,
  };
}

export type UpcomingRenewal = {
  enrollmentId: string;
  studentId: string;
  studentName: string;
  planName: string;
  priceCents: number;
  nextInvoiceDate: Date;
};

export async function listUpcomingRenewals(
  limit = 5,
  now: Date = new Date(),
): Promise<UpcomingRenewal[]> {
  const today = startOfToday(now);
  const rows = await prisma.enrollment.findMany({
    where: {
      status: "ACTIVE",
      nextInvoiceDate: { gte: today },
      plan: { planType: "RECURRING", isActive: true },
    },
    select: {
      id: true,
      studentId: true,
      nextInvoiceDate: true,
      student: { select: { firstName: true, lastName: true } },
      plan: { select: { name: true, priceCents: true } },
    },
    orderBy: { nextInvoiceDate: "asc" },
    take: limit,
  });
  return rows
    .filter((row) => row.nextInvoiceDate !== null)
    .map((row) => ({
      enrollmentId: row.id,
      studentId: row.studentId,
      studentName: `${row.student.firstName} ${row.student.lastName}`,
      planName: row.plan.name,
      priceCents: row.plan.priceCents,
      nextInvoiceDate: row.nextInvoiceDate as Date,
    }));
}

export async function listActivePlansForSelection() {
  return prisma.membershipPlan.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      planType: true,
      billingPeriod: true,
      priceCents: true,
      chargeOnlyWithAttendance: true,
    },
    orderBy: [{ planType: "asc" }, { name: "asc" }],
  });
}

export async function createMembershipPlan(input: {
  name: string;
  description: string | null;
  planType: PlanTypeValue;
  billingPeriod: BillingPeriodValue | null;
  priceCents: number;
  chargeOnlyWithAttendance?: boolean;
  isActive?: boolean;
}) {
  return prisma.membershipPlan.create({
    data: {
      name: input.name,
      description: input.description,
      planType: input.planType,
      billingPeriod: input.billingPeriod,
      priceCents: input.priceCents,
      isActive: input.isActive ?? true,
      // Only meaningful for recurring plans; keep the flag off for items so
      // editing a one-off plan can never leave a stray value behind.
      chargeOnlyWithAttendance:
        input.planType === "RECURRING"
          ? (input.chargeOnlyWithAttendance ?? false)
          : false,
    },
  });
}

export async function updateMembershipPlan(
  planId: string,
  input: {
    name: string;
    description: string | null;
    planType: PlanTypeValue;
    billingPeriod: BillingPeriodValue | null;
    priceCents: number;
    chargeOnlyWithAttendance?: boolean;
    isActive?: boolean;
  },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.membershipPlan.findUnique({
      where: { id: planId },
      select: { planType: true },
    });

    const updated = await tx.membershipPlan.update({
      where: { id: planId },
      data: {
        name: input.name,
        description: input.description,
        planType: input.planType,
        billingPeriod: input.billingPeriod,
        priceCents: input.priceCents,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        chargeOnlyWithAttendance:
          input.planType === "RECURRING"
            ? (input.chargeOnlyWithAttendance ?? false)
            : false,
      },
    });

    // A plan switched to recurring gains billing for its already-active
    // enrollments. Start them at the next cycle date and anchor the gate at
    // the switch so the first post-switch cycle is evaluated against real
    // attendance in [switchDate, firstCycleDate) instead of a zero-length
    // window that would skip it unconditionally.
    if (
      existing &&
      existing.planType !== "RECURRING" &&
      input.planType === "RECURRING"
    ) {
      const today = startOfToday();
      const period = input.billingPeriod ?? "MONTHLY";
      const firstCycleDate = advanceBillingDate(today, period);
      await tx.enrollment.updateMany({
        where: { planId, status: "ACTIVE" },
        data: {
          nextInvoiceDate: firstCycleDate,
          billingAnchorDay: period === "WEEKLY" ? null : today.getUTCDate(),
          gateFrom: today,
        },
      });
    }

    return updated;
  });
}

export async function setMembershipPlanActive(
  planId: string,
  isActive: boolean,
) {
  return prisma.membershipPlan.update({
    where: { id: planId },
    data: { isActive },
  });
}

export async function deleteMembershipPlan(planId: string): Promise<void> {
  const activeEnrollments = await prisma.enrollment.count({
    where: { planId, status: "ACTIVE" },
  });
  if (activeEnrollments > 0) {
    throw new Error(
      "This plan has active enrollments — end them or deactivate the plan instead.",
    );
  }
  const anyEnrollments = await prisma.enrollment.count({ where: { planId } });
  if (anyEnrollments > 0) {
    throw new Error(
      "This plan has historical enrollments and cannot be deleted — deactivate it instead.",
    );
  }
  await prisma.membershipPlan.delete({ where: { id: planId } });
}

// ---- enrollments --------------------------------------------------------

export async function enrollStudent(
  input: {
    studentId: string;
    planId: string;
    startDate: Date;
    nextInvoiceDate?: Date | null;
    billingAnchorDay?: number | null;
  },
  tx?: Prisma.TransactionClient,
): Promise<
  | { outcome: "created"; enrollmentId: string; planName: string }
  | { outcome: "already_enrolled" }
> {
  const enroll = async (db: Prisma.TransactionClient) => {
    // Serialise enrollment for the same student so two concurrent requests
    // cannot both observe "not enrolled" and create duplicate ACTIVE rows.
    const locked = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM students WHERE id = ${input.studentId} FOR UPDATE
    `;

    const plan = await db.membershipPlan.findUnique({
      where: { id: input.planId },
    });
    if (!plan || !plan.isActive) {
      throw new Error("That plan no longer exists or is inactive.");
    }
    if (locked.length === 0) throw new Error("Student not found.");

    const existing = await db.enrollment.findFirst({
      where: {
        studentId: input.studentId,
        planId: plan.id,
        status: { in: ["ACTIVE", "PAUSED"] },
      },
      select: { id: true },
    });
    if (existing) {
      return { outcome: "already_enrolled" as const };
    }

    const recurringNextInvoiceDate =
      plan.planType === "RECURRING"
        ? (input.nextInvoiceDate ?? input.startDate)
        : null;
    const enrollment = await db.enrollment.create({
      data: {
        studentId: input.studentId,
        planId: plan.id,
        startDate: input.startDate,
        nextInvoiceDate: recurringNextInvoiceDate,
        billingAnchorDay:
          recurringNextInvoiceDate === null || plan.billingPeriod === "WEEKLY"
            ? null
            : (input.billingAnchorDay ?? recurringNextInvoiceDate.getUTCDate()),
      },
      select: { id: true },
    });
    return {
      outcome: "created" as const,
      enrollmentId: enrollment.id,
      planName: plan.name,
    };
  };

  if (tx) return enroll(tx);
  try {
    return await prisma.$transaction((transaction) => enroll(transaction));
  } catch (error: unknown) {
    // The partial unique index is the hard backstop; a concurrent caller that
    // slipped through should report the same already-enrolled outcome. This
    // catch is outside the transaction so an aborted tx is never reused.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { outcome: "already_enrolled" };
    }
    throw error;
  }
}

// Membership hold. A paused enrollment is not billed (invoice generation only
// processes ACTIVE). nextInvoiceDate is left untouched while paused; resume
// moves it forward so the hold never back-bills.
export async function pauseEnrollment(
  enrollmentId: string,
  input: { reason: string | null; resumeAt: Date | null },
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM enrollments WHERE id = ${enrollmentId} FOR UPDATE
    `;
    if (locked.length === 0) throw new Error("Enrollment not found.");
    const enrollment = await tx.enrollment.findUnique({
      where: { id: enrollmentId },
      select: { status: true },
    });
    if (!enrollment) throw new Error("Enrollment not found.");
    if (enrollment.status !== "ACTIVE") {
      throw new Error("Only active enrollments can be paused.");
    }
    await tx.enrollment.update({
      where: { id: enrollmentId },
      data: {
        status: "PAUSED",
        pausedAt: new Date(),
        pauseReason: input.reason,
        resumeAt: input.resumeAt,
      },
    });
  });
}

export async function resumeEnrollment(
  enrollmentId: string,
  resumeDate: Date = new Date(),
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM enrollments WHERE id = ${enrollmentId} FOR UPDATE
      `;
      if (locked.length === 0) throw new Error("Enrollment not found.");
      const enrollment = await tx.enrollment.findUnique({
        where: { id: enrollmentId },
        select: {
          status: true,
          studentId: true,
          planId: true,
          nextInvoiceDate: true,
          billingAnchorDay: true,
          plan: { select: { planType: true, billingPeriod: true } },
        },
      });
      if (!enrollment) throw new Error("Enrollment not found.");
      if (enrollment.status !== "PAUSED") {
        throw new Error("Only paused enrollments can be resumed.");
      }
      const activeDuplicate = await tx.enrollment.findFirst({
        where: {
          studentId: enrollment.studentId,
          planId: enrollment.planId,
          status: "ACTIVE",
          id: { not: enrollmentId },
        },
        select: { id: true },
      });
      if (activeDuplicate) {
        throw new Error(
          "This student already has an active enrollment in that plan.",
        );
      }

      const today = startOfToday(resumeDate);
      // No back-billing: the next cycle is the later of the saved date and the
      // resume date (a hold that spanned a due date simply skips that cycle).
      const keepsScheduledCycle =
        enrollment.nextInvoiceDate !== null &&
        enrollment.nextInvoiceDate > today;
      const nextInvoiceDate = keepsScheduledCycle
        ? enrollment.nextInvoiceDate!
        : today;
      const recurring = enrollment.plan.planType === "RECURRING";
      const usesAnchor =
        recurring && enrollment.plan.billingPeriod !== "WEEKLY";
      const billingAnchorDay = !usesAnchor
        ? null
        : keepsScheduledCycle
          ? (enrollment.billingAnchorDay ?? nextInvoiceDate.getUTCDate())
          : today.getUTCDate();

      await tx.enrollment.update({
        where: { id: enrollmentId },
        data: {
          status: "ACTIVE",
          pausedAt: null,
          pauseReason: null,
          resumeAt: null,
          nextInvoiceDate: recurring ? nextInvoiceDate : null,
          billingAnchorDay,
        },
      });
    });
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new Error(
        "This student already has an active enrollment in that plan.",
      );
    }
    throw error;
  }
}

// Auto-resumes holds whose scheduled resume date has arrived. Called by the
// scheduler.
export async function resumeDueEnrollments(
  now: Date = new Date(),
): Promise<number> {
  const today = startOfToday(now);
  const due = await prisma.enrollment.findMany({
    where: { status: "PAUSED", resumeAt: { lte: today } },
    select: { id: true },
  });
  let resumed = 0;
  for (const enrollment of due) {
    try {
      await resumeEnrollment(enrollment.id, now);
      resumed += 1;
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        (error.message.includes("paused enrollments") ||
          error.message.includes("active enrollment") ||
          error.message.includes("not found"))
      ) {
        continue;
      }
      throw error;
    }
  }
  return resumed;
}

export async function endEnrollment(enrollmentId: string, endDate: Date) {
  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM enrollments WHERE id = ${enrollmentId} FOR UPDATE
    `;
    if (locked.length === 0) throw new Error("Enrollment not found.");
    const enrollment = await tx.enrollment.findUnique({
      where: { id: enrollmentId },
      select: { status: true },
    });
    if (!enrollment) throw new Error("Enrollment not found.");
    if (enrollment.status === "ENDED") return;
    await tx.enrollment.update({
      where: { id: enrollmentId },
      data: {
        status: "ENDED",
        endDate,
        nextInvoiceDate: null,
        billingAnchorDay: null,
      },
    });
  });
}

export async function listStudentEnrollments(studentId: string) {
  return prisma.enrollment.findMany({
    where: { studentId },
    include: { plan: true },
    orderBy: [{ status: "asc" }, { startDate: "desc" }],
  });
}

// ---- invoices -----------------------------------------------------------

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function nextInvoiceNumber(
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<number> {
  const aggregate = await client.invoice.aggregate({
    _max: { number: true },
  });
  return (aggregate._max.number ?? 0) + 1;
}

// A global max+1 can race two concurrent invoice creators. Retry with a fresh
// number when the collision is on the `number` unique index; any other unique
// conflict (e.g. enrollmentId+issueDate) propagates so callers can treat it as
// "already invoiced".
export function isInvoiceNumberConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;
  const target = error.meta?.target;
  const fields = Array.isArray(target)
    ? target
    : typeof target === "string"
      ? [target]
      : [];
  return fields.includes("number");
}

async function createInvoiceWithNumberRetry<T>(
  build: (number: number) => Promise<T>,
  tx?: Prisma.TransactionClient,
): Promise<T> {
  if (tx) {
    // Inside an outer transaction a unique violation aborts the transaction,
    // so the caller retries the whole transaction with a fresh number.
    return build(await nextInvoiceNumber(tx));
  }
  const MAX_ATTEMPTS = 5;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const number = await nextInvoiceNumber();
    try {
      return await build(number);
    } catch (error: unknown) {
      if (isInvoiceNumberConflict(error)) continue;
      throw error;
    }
  }
  throw new Error("Could not allocate a unique invoice number.");
}

export type InvoiceFinancials = {
  totalCents: number;
  paidCents: number;
  balanceCents: number;
};

export function computeInvoiceFinancials(invoice: {
  items: { quantity: number; unitPriceCents: number }[];
  payments: { amountCents: number }[];
  taxCents?: number | null;
}): InvoiceFinancials {
  const subtotalCents = invoice.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPriceCents,
    0,
  );
  const totalCents = subtotalCents + (invoice.taxCents ?? 0);
  const paidCents = invoice.payments.reduce(
    (sum, payment) => sum + payment.amountCents,
    0,
  );
  return { totalCents, paidCents, balanceCents: totalCents - paidCents };
}

export type CreateInvoiceLineItem = {
  description: string;
  quantity: number;
  unitPriceCents: number;
};

export type CreateInvoiceInput = {
  studentId: string;
  planId?: string | null;
  items?: CreateInvoiceLineItem[];
  issueDate: Date;
  dueDate: Date;
  notes: string | null;
  locationId?: string | null;
  enrollmentId?: string | null;
  createdById?: string | null;
};

export async function createInvoice(
  input: CreateInvoiceInput,
  tx?: Prisma.TransactionClient,
) {
  const db = tx ?? prisma;
  let lineItems = input.items?.filter((item) => item.quantity > 0) ?? [];
  if (lineItems.length === 0) {
    if (!input.planId) {
      throw new Error("Add at least one line item.");
    }
    const plan = await db.membershipPlan.findUnique({
      where: { id: input.planId },
    });
    if (!plan) {
      throw new Error("That plan no longer exists.");
    }
    lineItems = [
      {
        description: plan.name,
        quantity: 1,
        unitPriceCents: plan.priceCents,
      },
    ];
  }

  const { taxRatePercent, taxLabel: label } = await getMembershipsSettings();
  const subtotalCents = lineItems.reduce(
    (sum, item) => sum + item.quantity * item.unitPriceCents,
    0,
  );
  const taxCents = Math.round(subtotalCents * (taxRatePercent / 100));
  if (
    !Number.isSafeInteger(subtotalCents) ||
    !Number.isSafeInteger(taxCents) ||
    subtotalCents + taxCents > MAX_INVOICE_INT_CENTS ||
    subtotalCents > MAX_INVOICE_INT_CENTS ||
    taxCents > MAX_INVOICE_INT_CENTS
  ) {
    throw new Error("Invoice amount exceeds the supported limit.");
  }

  return createInvoiceWithNumberRetry(
    (number) =>
      db.invoice.create({
        data: {
          number,
          studentId: input.studentId,
          enrollmentId: input.enrollmentId ?? null,
          locationId: input.locationId ?? null,
          status: "OPEN",
          issueDate: input.issueDate,
          dueDate: input.dueDate,
          taxCents,
          taxLabel: taxCents > 0 ? label : null,
          notes: input.notes,
          createdById: input.createdById ?? null,
          items: {
            create: lineItems.map((item) => ({
              description: item.description,
              quantity: item.quantity,
              unitPriceCents: item.unitPriceCents,
            })),
          },
        },
      }),
    tx,
  );
}

export type InvoiceListRow = Prisma.InvoiceGetPayload<{
  include: typeof INVOICE_LIST_INCLUDE;
}> & { financials: InvoiceFinancials; isOverdue: boolean };

export type InvoiceListFilters = {
  status?: "OPEN" | "PAID" | "VOID";
  overdueOnly?: boolean;
  studentId?: string;
  studentName?: string;
  locationId?: string;
};

export type InvoiceListBaseFilters = {
  studentId?: string;
  studentName?: string;
  locationId?: string;
};

function buildInvoiceWhere(
  filters: InvoiceListFilters,
  today: Date,
): Prisma.InvoiceWhereInput {
  const where: Prisma.InvoiceWhereInput = {};
  if (filters.studentId) where.studentId = filters.studentId;
  if (filters.status) where.status = filters.status;
  if (filters.locationId) where.locationId = filters.locationId;
  if (filters.overdueOnly) {
    where.status = "OPEN";
    where.dueDate = { lt: today };
  }
  if (filters.studentName && filters.studentName.trim().length > 0) {
    const nameQuery = filters.studentName.trim();
    where.student = {
      OR: [
        { firstName: { contains: nameQuery, mode: "insensitive" } },
        { lastName: { contains: nameQuery, mode: "insensitive" } },
      ],
    };
  }
  return where;
}

const INVOICE_LIST_INCLUDE = {
  student: { select: { id: true, firstName: true, lastName: true } },
  location: { select: { id: true, name: true } },
  items: { select: { quantity: true, unitPriceCents: true } },
  payments: {
    select: {
      id: true,
      amountCents: true,
      method: true,
      reference: true,
      paidAt: true,
      recordedBy: { select: { name: true } },
    },
    orderBy: { paidAt: "desc" },
  },
} satisfies Prisma.InvoiceInclude;

function mapInvoiceRow(
  invoice: Prisma.InvoiceGetPayload<{ include: typeof INVOICE_LIST_INCLUDE }>,
  today: Date,
): InvoiceListRow {
  return {
    ...invoice,
    financials: computeInvoiceFinancials(invoice),
    isOverdue: invoice.status === "OPEN" && invoice.dueDate < today,
  };
}

export async function listInvoices(
  filters: InvoiceListFilters,
  page = 1,
  pageSize = 25,
): Promise<{ rows: InvoiceListRow[]; total: number }> {
  const today = startOfToday();
  const where = buildInvoiceWhere(filters, today);
  const [rows, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: INVOICE_LIST_INCLUDE,
      orderBy: [{ issueDate: "desc" }, { number: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    rows: rows.map((invoice) => mapInvoiceRow(invoice, today)),
    total,
  };
}

export async function listInvoicesForExport(
  filters: InvoiceListFilters,
  now: Date = new Date(),
): Promise<InvoiceListRow[]> {
  const today = startOfToday(now);
  const rows = await prisma.invoice.findMany({
    where: buildInvoiceWhere(filters, today),
    include: INVOICE_LIST_INCLUDE,
    orderBy: [{ issueDate: "desc" }, { number: "desc" }],
  });
  return rows.map((invoice) => mapInvoiceRow(invoice, today));
}

export type InvoiceStatusCounts = {
  all: number;
  open: number;
  overdue: number;
  paid: number;
  void: number;
};

export async function getInvoiceStatusCounts(
  filters: InvoiceListBaseFilters,
  now: Date = new Date(),
): Promise<InvoiceStatusCounts> {
  const today = startOfToday(now);
  const base = buildInvoiceWhere(filters, today);
  const [all, open, overdue, paid, voidCount] = await Promise.all([
    prisma.invoice.count({ where: base }),
    prisma.invoice.count({ where: { ...base, status: "OPEN" } }),
    prisma.invoice.count({
      where: { ...base, status: "OPEN", dueDate: { lt: today } },
    }),
    prisma.invoice.count({ where: { ...base, status: "PAID" } }),
    prisma.invoice.count({ where: { ...base, status: "VOID" } }),
  ]);
  return { all, open, overdue, paid, void: voidCount };
}

export type OverdueInvoiceTopItem = {
  invoiceId: string;
  number: number;
  studentName: string;
  balanceCents: number;
  daysOverdue: number;
};

export type OverdueInvoiceBreakdown = {
  invoiceCount: number;
  memberCount: number;
  totalBalanceCents: number;
  oldestDaysOverdue: number;
  topOverdue: OverdueInvoiceTopItem[];
};

export async function getOverdueInvoiceBreakdown(
  filters: InvoiceListBaseFilters = {},
  now: Date = new Date(),
): Promise<OverdueInvoiceBreakdown> {
  const today = startOfToday(now);
  const base = buildInvoiceWhere(filters, today);
  const invoices = await prisma.invoice.findMany({
    where: {
      ...base,
      status: "OPEN",
      dueDate: { lt: today },
    },
    select: {
      id: true,
      number: true,
      studentId: true,
      dueDate: true,
      taxCents: true,
      student: { select: { firstName: true, lastName: true } },
      items: { select: { quantity: true, unitPriceCents: true } },
      payments: { select: { amountCents: true } },
    },
  });

  const memberIds = new Set<string>();
  let invoiceCount = 0;
  let totalBalanceCents = 0;
  let oldestDaysOverdue = 0;
  const topItems: OverdueInvoiceTopItem[] = [];
  for (const invoice of invoices) {
    const balanceCents = computeInvoiceFinancials(invoice).balanceCents;
    if (balanceCents <= 0) continue;
    invoiceCount += 1;
    totalBalanceCents += balanceCents;
    memberIds.add(invoice.studentId);
    const daysOverdue = countOverdueDays(invoice.dueDate, today);
    if (daysOverdue > oldestDaysOverdue) oldestDaysOverdue = daysOverdue;
    topItems.push({
      invoiceId: invoice.id,
      number: invoice.number,
      studentName: `${invoice.student.firstName} ${invoice.student.lastName}`,
      balanceCents,
      daysOverdue,
    });
  }
  topItems.sort(
    (left, right) =>
      right.daysOverdue - left.daysOverdue ||
      right.balanceCents - left.balanceCents,
  );

  return {
    invoiceCount,
    memberCount: memberIds.size,
    totalBalanceCents,
    oldestDaysOverdue,
    topOverdue: topItems.slice(0, 3),
  };
}

export async function getInvoiceDetail(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      student: {
        select: { id: true, firstName: true, lastName: true, email: true },
      },
      location: { select: { id: true, name: true } },
      enrollment: { include: { plan: true } },
      createdBy: { select: { id: true, name: true } },
      items: true,
      payments: {
        include: { recordedBy: { select: { name: true } } },
        orderBy: { paidAt: "desc" },
      },
    },
  });
  if (!invoice) return null;

  const financials = computeInvoiceFinancials(invoice);
  return {
    ...invoice,
    financials,
    isOverdue: invoice.status === "OPEN" && invoice.dueDate < startOfToday(),
  };
}

type RecordPaymentInput = {
  invoiceId: string;
  amountCents: number;
  method: PaymentMethodValue;
  paidAt: Date;
  reference: string | null;
  recordedById: string | null;
};

async function recordPaymentInTransaction(
  tx: Prisma.TransactionClient,
  input: RecordPaymentInput,
) {
  // Lock the invoice row for the duration of the check + write. Two
  // concurrent payments on the same invoice would otherwise both read the
  // same balance and both pass, over-allocating the invoice.
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM invoices WHERE id = ${input.invoiceId} FOR UPDATE
  `;
  if (locked.length === 0) throw new Error("Invoice not found.");

  const invoice = await tx.invoice.findUnique({
    where: { id: input.invoiceId },
    include: {
      items: { select: { quantity: true, unitPriceCents: true } },
      payments: { select: { amountCents: true } },
    },
  });
  if (!invoice) throw new Error("Invoice not found.");
  if (invoice.status === "VOID") {
    throw new Error("This invoice is void — payments cannot be recorded.");
  }

  const financials = computeInvoiceFinancials(invoice);
  if (input.amountCents > financials.balanceCents) {
    throw new Error(
      "The payment exceeds the outstanding balance on this invoice.",
    );
  }

  const payment = await tx.payment.create({
    data: {
      invoiceId: input.invoiceId,
      amountCents: input.amountCents,
      method: input.method,
      paidAt: input.paidAt,
      reference: input.reference,
      recordedById: input.recordedById,
    },
  });
  await tx.invoice.update({
    where: { id: input.invoiceId },
    data: {
      status: input.amountCents === financials.balanceCents ? "PAID" : "OPEN",
    },
  });
  return payment;
}

export async function recordPayment(input: RecordPaymentInput) {
  return prisma.$transaction((tx) => recordPaymentInTransaction(tx, input));
}

// Records the full outstanding balance of each OPEN invoice in the set with a
// single shared method/date — the "a batch of members paid in cash" flow.
// Runs in one transaction so a failure on any invoice rolls the batch back
// rather than leaving a partial set recorded. Invoices that are already
// settled (or VOID/missing) are skipped.
export type RecordedPaymentSummary = {
  paymentId: string;
  invoiceId: string;
  amountCents: number;
};

export async function recordBulkPayments(input: {
  invoiceIds: string[];
  method: PaymentMethodValue;
  paidAt: Date;
  reference: string | null;
  recordedById: string | null;
}): Promise<{
  recorded: number;
  skipped: number;
  recordedInvoiceIds: string[];
  recordedPayments: RecordedPaymentSummary[];
}> {
  // Deterministic lock order (sorted ids) prevents deadlocks when two bulk
  // payments contain the same invoices in a different order.
  const uniqueInvoiceIds = [...new Set(input.invoiceIds)].sort();
  return prisma.$transaction(async (tx) => {
    const recordedInvoiceIds: string[] = [];
    const recordedPayments: RecordedPaymentSummary[] = [];
    for (const invoiceId of uniqueInvoiceIds) {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM invoices WHERE id = ${invoiceId} FOR UPDATE
      `;
      if (locked.length === 0) continue;
      const invoice = await tx.invoice.findUnique({
        where: { id: invoiceId },
        include: {
          items: { select: { quantity: true, unitPriceCents: true } },
          payments: { select: { amountCents: true } },
        },
      });
      if (!invoice || invoice.status !== "OPEN") continue;
      const { balanceCents } = computeInvoiceFinancials(invoice);
      if (balanceCents <= 0) continue;
      const payment = await recordPaymentInTransaction(tx, {
        invoiceId,
        amountCents: balanceCents,
        method: input.method,
        paidAt: input.paidAt,
        reference: input.reference,
        recordedById: input.recordedById,
      });
      recordedInvoiceIds.push(invoiceId);
      recordedPayments.push({
        paymentId: payment.id,
        invoiceId,
        amountCents: payment.amountCents,
      });
    }

    return {
      recorded: recordedInvoiceIds.length,
      skipped: uniqueInvoiceIds.length - recordedInvoiceIds.length,
      recordedInvoiceIds,
      recordedPayments,
    };
  });
}

export type DeletedPaymentSummary = {
  paymentId: string;
  invoiceId: string;
  invoiceNumber: number;
  amountCents: number;
  method: PaymentMethodValue;
  paidAt: Date;
  reference: string | null;
};

export async function deletePayment(
  paymentId: string,
): Promise<DeletedPaymentSummary> {
  return prisma.$transaction(async (tx) => {
    const initial = await tx.payment.findUnique({
      where: { id: paymentId },
      select: { invoiceId: true },
    });
    if (!initial) throw new Error("Payment not found.");

    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM invoices WHERE id = ${initial.invoiceId} FOR UPDATE
    `;
    if (locked.length === 0) throw new Error("Invoice not found.");

    const invoice = await tx.invoice.findUnique({
      where: { id: initial.invoiceId },
      include: {
        items: { select: { quantity: true, unitPriceCents: true } },
        payments: { select: { id: true, amountCents: true } },
      },
    });
    if (!invoice) throw new Error("Invoice not found.");
    if (invoice.status === "VOID") {
      throw new Error("This invoice is void - its payments cannot be deleted.");
    }

    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        invoiceId: true,
        amountCents: true,
        method: true,
        paidAt: true,
        reference: true,
      },
    });
    if (!payment || payment.invoiceId !== invoice.id) {
      throw new Error("Payment not found.");
    }

    const remainingCents = invoice.payments
      .filter((row) => row.id !== paymentId)
      .reduce((sum, row) => sum + row.amountCents, 0);
    const totalCents = computeInvoiceFinancials(invoice).totalCents;

    await tx.payment.delete({ where: { id: paymentId } });
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { status: remainingCents >= totalCents ? "PAID" : "OPEN" },
    });

    return {
      paymentId: payment.id,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      amountCents: payment.amountCents,
      method: payment.method,
      paidAt: payment.paidAt,
      reference: payment.reference,
    };
  });
}

export async function voidInvoice(invoiceId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // Lock the invoice row so a concurrent payment recording cannot slip in
    // between the payment check and the status flip.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM invoices WHERE id = ${invoiceId} FOR UPDATE
    `;
    if (locked.length === 0) throw new Error("Invoice not found.");
    const invoice = await tx.invoice.findUnique({
      where: { id: invoiceId },
      select: { status: true, _count: { select: { payments: true } } },
    });
    if (!invoice) throw new Error("Invoice not found.");
    if (invoice.status === "PAID") {
      throw new Error(
        "A paid invoice cannot be voided — delete its payments first.",
      );
    }
    // A voided invoice keeps its payments (and they still count as revenue)
    // with no in-app way to correct it, so require clearing payments first.
    if (invoice._count.payments > 0) {
      throw new Error(
        "This invoice has payments recorded — delete them before voiding.",
      );
    }
    await tx.invoice.update({
      where: { id: invoiceId },
      data: { status: "VOID" },
    });
  });
}

// ---- scheduled invoice generation ---------------------------------------

// Safety cap so a corrupt nextInvoiceDate (years in the past) cannot create
// thousands of invoices in one tick.
const MAX_CATCH_UP_INVOICES = 24;

export type GenerateInvoicesResult = {
  generated: number;
  // Cycles skipped because an attendance-gated plan's member had no trained
  // session since the previous invoice. Surfaced to the caller so the
  // scheduler result and the manual "Generate now" report can say so.
  skipped: number;
};

async function processDueEnrollmentInTransaction(
  tx: Prisma.TransactionClient,
  enrollmentId: string,
  today: Date,
  issueDueDays: number,
  taxRatePercent: number,
  taxLabel: string | null,
): Promise<GenerateInvoicesResult> {
  const enrollment = await tx.enrollment.findUnique({
    where: { id: enrollmentId },
    include: { plan: true },
  });
  if (
    !enrollment ||
    enrollment.status !== "ACTIVE" ||
    enrollment.plan.planType !== "RECURRING" ||
    !enrollment.plan.isActive
  ) {
    return { generated: 0, skipped: 0 };
  }
  if (
    enrollment.nextInvoiceDate !== null &&
    enrollment.nextInvoiceDate > today
  ) {
    return { generated: 0, skipped: 0 };
  }

  const period = enrollment.plan.billingPeriod ?? "MONTHLY";
  let cycleDate = new Date(enrollment.nextInvoiceDate ?? today);
  const anchorDay = enrollment.billingAnchorDay ?? cycleDate.getUTCDate();
  let iterations = 0;
  let generated = 0;
  let skipped = 0;

  // Attendance-gated plans bill only when the member trained since the
  // last invoice. The window is [gateAnchor, cycleDate): in-advance billing
  // means each invoice covers the cycle it opens, so the observable check is
  // "did they train during the period just billed?". A brand-new enrollment
  // has no anchor (first invoice exempt — the dojo chose to enroll them);
  // an enrollment whose plan was switched to recurring uses gateFrom so the
  // first invoice after the switch is gated from that date.
  const gated = enrollment.plan.chargeOnlyWithAttendance;
  const lastInvoice = await tx.invoice.findFirst({
    where: { enrollmentId: enrollment.id },
    orderBy: { issueDate: "desc" },
    select: { issueDate: true },
  });
  const invoiceAnchor = lastInvoice?.issueDate ?? null;
  let gateAnchor =
    enrollment.gateFrom &&
    (!invoiceAnchor || enrollment.gateFrom > invoiceAnchor)
      ? enrollment.gateFrom
      : invoiceAnchor;

  while (cycleDate <= today && iterations < MAX_CATCH_UP_INVOICES) {
    if (gated && gateAnchor !== null) {
      const attended = await tx.attendance.count({
        where: {
          studentId: enrollment.studentId,
          status: {
            in: TRAINED_STATUSES as unknown as AttendanceStatusValue[],
          },
          session: { date: { gte: gateAnchor, lt: cycleDate } },
        },
      });
      if (attended === 0) {
        // No attendance since the last invoice — skip the charge, but
        // keep the cycle moving so a later training still bills.
        skipped++;
        cycleDate = advanceBillingDate(cycleDate, period, anchorDay);
        iterations++;
        continue;
      }
    }

    // Skip cycles that already have an invoice (a crashed or overlapping
    // previous run may not have advanced nextInvoiceDate).
    const alreadyInvoiced = await tx.invoice.findFirst({
      where: { enrollmentId: enrollment.id, issueDate: cycleDate },
      select: { id: true },
    });
    if (!alreadyInvoiced) {
      const taxCents = Math.round(
        enrollment.plan.priceCents * (taxRatePercent / 100),
      );
      await tx.invoice.create({
        data: {
          number: await nextInvoiceNumber(tx),
          studentId: enrollment.studentId,
          enrollmentId: enrollment.id,
          status: "OPEN",
          issueDate: cycleDate,
          dueDate: addDays(cycleDate, issueDueDays),
          taxCents,
          taxLabel: taxCents > 0 ? taxLabel : null,
          notes: null,
          items: {
            create: {
              description: enrollment.plan.name,
              quantity: 1,
              unitPriceCents: enrollment.plan.priceCents,
            },
          },
        },
      });
      generated++;
    }
    gateAnchor = cycleDate;
    cycleDate = advanceBillingDate(cycleDate, period, anchorDay);
    iterations++;
  }

  await tx.enrollment.update({
    where: { id: enrollment.id },
    data: {
      nextInvoiceDate: cycleDate,
      billingAnchorDay: period === "WEEKLY" ? null : anchorDay,
    },
  });
  return { generated, skipped };
}

export async function generateDueInvoices(
  now: Date = new Date(),
  issueDueDays: number = 14,
): Promise<GenerateInvoicesResult> {
  const today = startOfToday(now);
  const dueEnrollments = await prisma.enrollment.findMany({
    where: {
      status: "ACTIVE",
      // A missing nextInvoiceDate (e.g. an enrollment created while the plan
      // was a one-off, then switched to recurring) must still bill — treat it
      // as due now rather than skipping the member forever.
      OR: [{ nextInvoiceDate: { lte: today } }, { nextInvoiceDate: null }],
      plan: { planType: "RECURRING", isActive: true },
    },
    select: { id: true },
  });

  let generated = 0;
  let skipped = 0;
  const { taxRatePercent, taxLabel } = await getMembershipsSettings();
  for (const due of dueEnrollments) {
    const MAX_ATTEMPTS = 5;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      try {
        const result = await prisma.$transaction(async (tx) => {
          // Lock the enrollment row for the full check + invoice write, so a
          // concurrent pause/end/resume cannot bill a stopped membership.
          const locked = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM enrollments WHERE id = ${due.id} FOR UPDATE
          `;
          if (locked.length === 0) return { generated: 0, skipped: 0 };
          return processDueEnrollmentInTransaction(
            tx,
            due.id,
            today,
            issueDueDays,
            taxRatePercent,
            taxLabel,
          );
        });
        generated += result.generated;
        skipped += result.skipped;
        break;
      } catch (error: unknown) {
        // A unique collision on the global invoice number aborts the
        // transaction; retry the whole enrollment with a fresh number.
        if (isUniqueConstraintError(error) && attempt < MAX_ATTEMPTS - 1) {
          continue;
        }
        throw error;
      }
    }
  }

  return { generated, skipped };
}

// ---- overdue & suspension -----------------------------------------------

export type OverdueStudentRow = {
  studentId: string;
  studentName: string;
  invoiceId: string;
  invoiceNumber: number;
  dueDate: Date;
  daysOverdue: number;
  balanceCents: number;
};

export type OverdueInvoiceSummary = {
  count: number;
  totalBalanceCents: number;
  oldestDaysOverdue: number;
};

export async function getOverdueInvoiceSummary(
  now: Date = new Date(),
): Promise<OverdueInvoiceSummary> {
  const today = startOfToday(now);
  const invoices = await prisma.invoice.findMany({
    where: { status: "OPEN", dueDate: { lt: today } },
    include: {
      items: { select: { quantity: true, unitPriceCents: true } },
      payments: { select: { amountCents: true } },
    },
  });

  let count = 0;
  let totalBalanceCents = 0;
  let oldestDaysOverdue = 0;
  for (const invoice of invoices) {
    const balanceCents = computeInvoiceFinancials(invoice).balanceCents;
    if (balanceCents <= 0) continue;
    count += 1;
    totalBalanceCents += balanceCents;
    const daysOverdue = Math.floor(
      (today.getTime() - invoice.dueDate.getTime()) / 86_400_000,
    );
    if (daysOverdue > oldestDaysOverdue) oldestDaysOverdue = daysOverdue;
  }

  return { count, totalBalanceCents, oldestDaysOverdue };
}

export async function listOverdueStudents(
  limit = 10,
  now: Date = new Date(),
): Promise<OverdueStudentRow[]> {
  const today = startOfToday(now);
  const invoices = await prisma.invoice.findMany({
    where: { status: "OPEN", dueDate: { lt: today } },
    include: {
      student: { select: { id: true, firstName: true, lastName: true } },
      items: { select: { quantity: true, unitPriceCents: true } },
      payments: { select: { amountCents: true } },
    },
    orderBy: { dueDate: "asc" },
  });

  return invoices
    .map((invoice) => {
      const daysOverdue = Math.floor(
        (today.getTime() - invoice.dueDate.getTime()) / 86_400_000,
      );
      return {
        studentId: invoice.student.id,
        studentName: `${invoice.student.firstName} ${invoice.student.lastName}`,
        invoiceId: invoice.id,
        invoiceNumber: invoice.number,
        dueDate: invoice.dueDate,
        daysOverdue,
        balanceCents: computeInvoiceFinancials(invoice).balanceCents,
      };
    })
    .filter((row) => row.balanceCents > 0)
    .sort((a, b) => b.daysOverdue - a.daysOverdue)
    .slice(0, limit);
}

export type StudentSuspension = {
  suspended: boolean;
  daysOverdue: number;
  suspendAfterDays: number;
};

// A student is suspended when any OPEN invoice is more than
// suspendAfterOverdueDays past due (0 disables suspension).
export async function getStudentSuspension(
  studentId: string,
  now: Date = new Date(),
): Promise<StudentSuspension> {
  const { suspendAfterOverdueDays } = await getMembershipsSettings();
  const today = startOfToday(now);

  const overdueInvoices = await prisma.invoice.findMany({
    where: { studentId, status: "OPEN", dueDate: { lt: today } },
    include: {
      items: { select: { quantity: true, unitPriceCents: true } },
      payments: { select: { amountCents: true } },
    },
    orderBy: { dueDate: "asc" },
  });

  // Judge suspension from every overdue invoice that still has a balance: a
  // single zero-balance OPEN row (e.g. a $0 plan that never flips to PAID)
  // must not mask genuinely unpaid later invoices.
  const oldestUnpaid = overdueInvoices.find(
    (invoice) => computeInvoiceFinancials(invoice).balanceCents > 0,
  );

  if (!oldestUnpaid) {
    return {
      suspended: false,
      daysOverdue: 0,
      suspendAfterDays: suspendAfterOverdueDays,
    };
  }

  const daysOverdue = Math.floor(
    (today.getTime() - oldestUnpaid.dueDate.getTime()) / 86_400_000,
  );

  return {
    suspended:
      suspendAfterOverdueDays > 0 && daysOverdue >= suspendAfterOverdueDays,
    daysOverdue,
    suspendAfterDays: suspendAfterOverdueDays,
  };
}
