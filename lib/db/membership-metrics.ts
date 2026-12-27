export type BillingPeriodValue =
  "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | null | undefined;

/**
 * Estimated monthly recurring value for one active recurring enrollment.
 * Weekly plans normalise at 52 weeks / 12 months; quarterly at price / 3;
 * yearly at price / 12; monthly stays as-is. Each normalized amount is
 * rounded to the nearest cent before summing.
 */
export function normalizedMonthlyCents(
  priceCents: number,
  billingPeriod: BillingPeriodValue,
): number {
  switch (billingPeriod) {
    case "WEEKLY":
      return Math.round((priceCents * 52) / 12);
    case "MONTHLY":
      return priceCents;
    case "QUARTERLY":
      return Math.round(priceCents / 3);
    case "YEARLY":
      return Math.round(priceCents / 12);
    default:
      return 0;
  }
}

export function countOverdueDays(dueDate: Date, today: Date): number {
  if (dueDate >= today) return 0;
  return Math.floor((today.getTime() - dueDate.getTime()) / 86_400_000);
}

// Stored date-only values are UTC midnight. Deriving their day with local
// getters shifts them backwards in UTC-negative zones; always use UTC getters
// for stored calendar dates.
export function utcDateOnly(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function daysUntilDate(target: Date, todayUtcMidnight: Date): number {
  return Math.max(
    0,
    Math.round(
      (utcDateOnly(target).getTime() - todayUtcMidnight.getTime()) / 86_400_000,
    ),
  );
}

export type RecurringEnrollmentPrice = {
  plan: {
    priceCents: number;
    billingPeriod: BillingPeriodValue;
  };
};

export function estimateMonthlyRecurringCents(
  enrollments: RecurringEnrollmentPrice[],
): number {
  let total = 0;
  for (const enrollment of enrollments) {
    total += normalizedMonthlyCents(
      enrollment.plan.priceCents,
      enrollment.plan.billingPeriod,
    );
  }
  return total;
}
