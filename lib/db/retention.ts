import type { Prisma } from "../../prisma/generated/prisma/client";

import { TRAINED_STATUSES } from "@/lib/schemas/attendance";
import { localMidnight } from "@/lib/calendar-date";

// ACTIVE students with no trained (PRESENT/LATE) attendance inside this window,
// measured from their last trained session or, for students who have never
// trained, from the day they joined (a grace period for fresh joiners).
//
// Date conventions used here:
// - ClassSession.date (and therefore attendance session dates) is stored as
//   UTC midnight of the local calendar day (see ensureUpcomingSessions /
//   ensureHistoricalSession). "Calendar keys" below stay in that convention
//   so SQL comparisons against session.date line up.
// - joinedAt is a real wall-clock timestamp, so its day boundary must be a
//   real local-midnight instant, not a UTC-midnight calendar key. Mixing the
//   two shifts the 14-day boundary in non-UTC deployments.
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

// Local calendar day of a stored UTC-midnight session date.
export function sessionCalendarKey(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

// A student is at risk when the most recent "trained" day (or joinedAt when
// they have never trained) is at least `days` calendar days before today.
// Returned as a UTC-midnight calendar key for comparing session.date.
export function atRiskThreshold(
  now: Date = new Date(),
  days: number = AT_RISK_WINDOW_DAYS,
): Date {
  return addUtcDays(utcMidnightOf(now), -days);
}

// Real local-midnight instant used to compare the joinedAt timestamp: a
// student who joined on the boundary calendar day is not yet at risk.
export function atRiskJoinCutoff(
  now: Date = new Date(),
  days: number = AT_RISK_WINDOW_DAYS,
): Date {
  return localMidnight(now, -days + 1);
}

export function atRiskStudentWhere(
  now: Date = new Date(),
  days: number = AT_RISK_WINDOW_DAYS,
): Prisma.StudentWhereInput {
  const threshold = atRiskThreshold(now, days);
  const joinCutoff = atRiskJoinCutoff(now, days);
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
  const reference = lastAttendedAt
    ? sessionCalendarKey(lastAttendedAt)
    : utcMidnightOf(joinedAt);
  return Math.floor((today.getTime() - reference.getTime()) / 86_400_000);
}

// Mirrors atRiskStudentWhere exactly so JS filters/lists agree with SQL in
// every timezone. Kept as the single JS-side predicate for callers/tests.
export function isAtRiskStudent(
  student: { lastAttendedAt: Date | null; joinedAt: Date },
  now: Date = new Date(),
  days: number = AT_RISK_WINDOW_DAYS,
): boolean {
  if (student.joinedAt >= atRiskJoinCutoff(now, days)) return false;
  if (student.lastAttendedAt) {
    return (
      sessionCalendarKey(student.lastAttendedAt).getTime() <=
      atRiskThreshold(now, days).getTime()
    );
  }
  return true;
}
