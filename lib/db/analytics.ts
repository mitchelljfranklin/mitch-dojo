import { prisma } from "@/lib/prisma";
import {
  TRAINED_STATUSES,
  type AttendanceStatusValue,
} from "@/lib/schemas/attendance";

// Read-only aggregates for the analytics page. Everything is computed from
// existing rows in JS after one bounded query per concern — the volume of a
// single dojo makes SQL group-bys unnecessary and keeps the buckets testable.

function utcMidnightOf(date: Date): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

// --------------- overview counters ---------------

export type AnalyticsOverview = {
  activeStudents: number;
  newActiveInRange: number;
  trialStudents: number;
  openTrialsNeedingFollowUp: number;
  activeEnrollments: number;
  revenueThisMonthCents: number;
  paymentsThisMonth: number;
  collectedInRangeCents: number;
  paymentsInRange: number;
};

export async function getAnalyticsOverview(
  now: Date = new Date(),
  locationId?: string,
  rangeDays = 30,
): Promise<AnalyticsOverview> {
  const monthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1));
  const today = utcMidnightOf(now);
  const rangeEnd = addDays(today, 1);
  const rangeStart = addDays(rangeEnd, -Math.max(1, rangeDays));
  const locationStudentFilter = locationId
    ? { locations: { some: { locationId } } }
    : {};
  const paymentLocationFilter = locationId ? { invoice: { locationId } } : {};

  const [
    activeStudents,
    newActiveInRange,
    trialStudents,
    openTrialsNeedingFollowUp,
    activeEnrollments,
    monthPayments,
    rangePayments,
  ] = await Promise.all([
    prisma.student.count({
      where: { status: "ACTIVE", ...locationStudentFilter },
    }),
    prisma.student.count({
      where: {
        status: "ACTIVE",
        joinedAt: { gte: addDays(today, -(Math.max(1, rangeDays) - 1)) },
        ...locationStudentFilter,
      },
    }),
    prisma.student.count({
      where: { status: "TRIAL", ...locationStudentFilter },
    }),
    prisma.student.count({
      where: {
        status: "TRIAL",
        trialStage: { in: ["NEW", "CONTACTED"] },
        ...locationStudentFilter,
      },
    }),
    prisma.enrollment.count({
      where: {
        status: "ACTIVE",
        student: {
          status: { in: ["ACTIVE", "TRIAL"] },
          ...locationStudentFilter,
        },
      },
    }),
    prisma.payment.findMany({
      where: { paidAt: { gte: monthStart, lt: monthEnd } },
      select: { amountCents: true, paidAt: true },
    }),
    prisma.payment.findMany({
      where: {
        paidAt: { gte: rangeStart, lt: rangeEnd },
        ...paymentLocationFilter,
      },
      select: { amountCents: true },
    }),
  ]);

  const inMonth = monthPayments.filter(
    (payment) =>
      payment.paidAt.getTime() >= monthStart.getTime() &&
      payment.paidAt.getTime() < monthEnd.getTime(),
  );

  return {
    activeStudents,
    newActiveInRange,
    trialStudents,
    openTrialsNeedingFollowUp,
    activeEnrollments,
    revenueThisMonthCents: inMonth.reduce(
      (sum, payment) => sum + payment.amountCents,
      0,
    ),
    paymentsThisMonth: inMonth.length,
    collectedInRangeCents: rangePayments.reduce(
      (sum, payment) => sum + payment.amountCents,
      0,
    ),
    paymentsInRange: rangePayments.length,
  };
}

// --------------- attendance trend (weekly) ---------------

export type AttendanceTrendBucket = {
  // ISO date (UTC midnight) of the bucket's first day.
  weekStart: string;
  attendances: number;
  uniqueAttendees: number;
  sessionsHeld: number;
};

export async function getAttendanceTrend(
  weeks = 12,
  locationId?: string,
  now: Date = new Date(),
): Promise<AttendanceTrendBucket[]> {
  // Session dates are UTC-midnight of the local calendar date (see
  // ensureUpcomingSessions), so "today" as a date value is
  // utcMidnightOf(now). Buckets are 7-day windows with an EXCLUSIVE end;
  // the last window ends tomorrow so today's sessions land in it.
  const today = utcMidnightOf(now);
  const rangeEnd = addDays(today, 1);
  const rangeStart = addDays(rangeEnd, -(weeks * 7));

  const attendanceRows = await prisma.attendance.findMany({
    where: {
      status: { in: TRAINED_STATUSES as unknown as AttendanceStatusValue[] },
      session: {
        date: { gte: rangeStart, lt: rangeEnd },
        ...(locationId ? { locationId } : {}),
      },
    },
    select: { studentId: true, session: { select: { date: true } } },
  });

  const heldSessions = await prisma.classSession.findMany({
    where: {
      date: { gte: rangeStart, lt: rangeEnd },
      ...(locationId ? { locationId } : {}),
      attendance: { some: {} },
    },
    select: { date: true },
  });

  const buckets: AttendanceTrendBucket[] = [];
  for (let index = 0; index < weeks; index++) {
    const bucketStart = addDays(rangeStart, index * 7);
    const bucketEnd = addDays(bucketStart, 7);
    const inBucket = attendanceRows.filter((row) => {
      const date = row.session.date.getTime();
      return date >= bucketStart.getTime() && date < bucketEnd.getTime();
    });

    buckets.push({
      weekStart: bucketStart.toISOString().slice(0, 10),
      attendances: inBucket.length,
      uniqueAttendees: new Set(inBucket.map((row) => row.studentId)).size,
      sessionsHeld: heldSessions.filter(
        (session) =>
          session.date.getTime() >= bucketStart.getTime() &&
          session.date.getTime() < bucketEnd.getTime(),
      ).length,
    });
  }

  return buckets;
}

// --------------- revenue trend (monthly) ---------------

export type RevenueTrendBucket = {
  // "YYYY-MM"
  month: string;
  collectedCents: number;
  payments: number;
};

export async function getRevenueTrend(
  months = 6,
  locationId?: string,
  now: Date = new Date(),
): Promise<RevenueTrendBucket[]> {
  const rangeStart = new Date(
    Date.UTC(now.getFullYear(), now.getMonth() - (months - 1), 1),
  );
  const rangeEnd = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1));

  const payments = await prisma.payment.findMany({
    where: {
      paidAt: { gte: rangeStart, lt: rangeEnd },
      invoice: {
        // Null-location invoices (school-wide memberships) only count
        // towards "All locations" — a filter excludes them by design.
        ...(locationId ? { locationId } : {}),
      },
    },
    select: { amountCents: true, paidAt: true },
  });

  const buckets: RevenueTrendBucket[] = [];
  for (let index = months - 1; index >= 0; index--) {
    const bucketStart = new Date(
      Date.UTC(now.getFullYear(), now.getMonth() - index, 1),
    );
    const bucketEnd = new Date(
      Date.UTC(now.getFullYear(), now.getMonth() - index + 1, 1),
    );
    const monthPayments = payments.filter((payment) => {
      const paidAt = payment.paidAt.getTime();
      return paidAt >= bucketStart.getTime() && paidAt < bucketEnd.getTime();
    });

    buckets.push({
      month: bucketStart.toISOString().slice(0, 7),
      collectedCents: monthPayments.reduce(
        (sum, payment) => sum + payment.amountCents,
        0,
      ),
      payments: monthPayments.length,
    });
  }

  return buckets;
}

// --------------- retention signals ---------------

export type AtRiskStudent = {
  studentId: string;
  name: string;
  photoKey: string | null;
  lastAttendedAt: Date | null;
  daysSince: number;
  email: string | null;
  phone: string | null;
  guardianEmail: string | null;
  guardianPhone: string | null;
};

// ACTIVE students with no trained session in the last `days` days. For
// students who never trained, daysSince falls back to days since joining —
// a natural grace period that spares fresh joiners. Ordered worst first.
export async function getAtRiskStudents(
  days = 14,
  limit = 10,
  now: Date = new Date(),
  locationId?: string,
): Promise<AtRiskStudent[]> {
  const today = utcMidnightOf(now);

  const activeStudents = await prisma.student.findMany({
    where: {
      status: "ACTIVE",
      ...(locationId ? { locations: { some: { locationId } } } : {}),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      photoKey: true,
      joinedAt: true,
      email: true,
      phone: true,
      guardianEmail: true,
      guardianPhone: true,
      attendance: {
        where: {
          status: {
            in: TRAINED_STATUSES as unknown as AttendanceStatusValue[],
          },
        },
        select: { session: { select: { date: true } } },
        orderBy: { session: { date: "desc" } },
        take: 1,
      },
    },
  });

  return activeStudents
    .map((student) => {
      const lastDate = student.attendance[0]?.session.date ?? null;
      return {
        studentId: student.id,
        name: `${student.firstName} ${student.lastName}`,
        photoKey: student.photoKey,
        lastAttendedAt: lastDate,
        daysSince: lastDate
          ? Math.floor((today.getTime() - lastDate.getTime()) / 86_400_000)
          : Math.floor(
              (today.getTime() - utcMidnightOf(student.joinedAt).getTime()) /
                86_400_000,
            ),
        email: student.email,
        phone: student.phone,
        guardianEmail: student.guardianEmail,
        guardianPhone: student.guardianPhone,
      };
    })
    .filter((row) => row.daysSince >= days)
    .sort((a, b) => b.daysSince - a.daysSince)
    .slice(0, limit);
}

// --------------- members per location ---------------

export type LocationMembership = {
  locationId: string;
  locationName: string;
  members: number;
};

export async function getMembersPerLocation(
  locationId?: string,
): Promise<LocationMembership[]> {
  const locations = await prisma.location.findMany({
    where: { isActive: true, ...(locationId ? { id: locationId } : {}) },
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          studentLocations: {
            where: { student: { status: { in: ["ACTIVE", "TRIAL"] } } },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return locations.map((location) => ({
    locationId: location.id,
    locationName: location.name,
    members: location._count.studentLocations,
  }));
}
