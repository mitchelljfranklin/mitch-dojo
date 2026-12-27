import type { Prisma } from "../../prisma/generated/prisma/client";

import { TRAINED_STATUSES } from "@/lib/schemas/attendance";

// ACTIVE students with no trained (PRESENT/LATE) attendance inside this window,
// measured from their last trained session or, for students who have never
// trained, from the day they joined (a grace period for fresh joiners).
export const AT_RISK_WINDOW_DAYS = 14;

export function utcMidnightOf(date: Date): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

export function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

// A student is at risk when the most recent "trained" day (or joinedAt when
// they have never trained) is at least `days` calendar days before today.
export function atRiskThreshold(
  now: Date = new Date(),
  days: number = AT_RISK_WINDOW_DAYS,
): Date {
  return addUtcDays(utcMidnightOf(now), -days);
}

export function atRiskStudentWhere(
  now: Date = new Date(),
  days: number = AT_RISK_WINDOW_DAYS,
): Prisma.StudentWhereInput {
  const threshold = atRiskThreshold(now, days);
  const joinCutoff = addUtcDays(threshold, 1);
  return {
    status: "ACTIVE",
    joinedAt: { lt: joinCutoff },
    NOT: {
      attendance: {
        some: {
          status: { in: [...TRAINED_STATUSES] },
          session: { date: { gt: threshold } },
        },
      },
    },
  };
}

export function daysSinceLastTrained(
  lastAttendedAt: Date | null,
  joinedAt: Date,
  now: Date = new Date(),
): number {
  const today = utcMidnightOf(now);
  const reference = lastAttendedAt ?? utcMidnightOf(joinedAt);
  return Math.floor((today.getTime() - reference.getTime()) / 86_400_000);
}

export function isAtRiskStudent(
  student: { lastAttendedAt: Date | null; joinedAt: Date },
  now: Date = new Date(),
  days: number = AT_RISK_WINDOW_DAYS,
): boolean {
  return (
    daysSinceLastTrained(student.lastAttendedAt, student.joinedAt, now) >= days
  );
}
