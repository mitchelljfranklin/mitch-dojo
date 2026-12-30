export const ANALYTICS_RANGE_KEYS = ["30d", "90d", "12m"] as const;

export type AnalyticsRangeKey = (typeof ANALYTICS_RANGE_KEYS)[number];

export type AnalyticsRangeConfig = {
  key: AnalyticsRangeKey;
  days: number;
  attendanceWeeks: number;
  revenueMonths: number;
};

const RANGE_CONFIG: Record<AnalyticsRangeKey, AnalyticsRangeConfig> = {
  "30d": { key: "30d", days: 30, attendanceWeeks: 5, revenueMonths: 1 },
  "90d": { key: "90d", days: 90, attendanceWeeks: 13, revenueMonths: 3 },
  "12m": { key: "12m", days: 365, attendanceWeeks: 53, revenueMonths: 12 },
};

export const DEFAULT_ANALYTICS_RANGE: AnalyticsRangeKey = "90d";

export function parseAnalyticsRange(
  value: string | undefined,
): AnalyticsRangeKey {
  if (value && (ANALYTICS_RANGE_KEYS as readonly string[]).includes(value)) {
    return value as AnalyticsRangeKey;
  }
  return DEFAULT_ANALYTICS_RANGE;
}

export function getAnalyticsRange(
  key: AnalyticsRangeKey,
): AnalyticsRangeConfig {
  return RANGE_CONFIG[key];
}

// Noon instant N calendar days before `now`, positioned so the previous
// equal-length window ends the day before the current window starts.
export function previousAnalyticsPeriodNow(now: Date, days: number): Date {
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - Math.max(1, days),
    12,
  );
}
