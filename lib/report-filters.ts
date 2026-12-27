export const REPORT_TABS = ["attendance", "revenue", "celebrations"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];

export const REPORT_DAY_WINDOWS = [30, 90, 365] as const;
export type ReportDayWindow = (typeof REPORT_DAY_WINDOWS)[number];

export const REPORT_MONTH_WINDOWS = [3, 6, 12] as const;
export type ReportMonthWindow = (typeof REPORT_MONTH_WINDOWS)[number];

export const DEFAULT_REPORT_TAB: ReportTab = "attendance";
export const DEFAULT_REPORT_DAYS: ReportDayWindow = 30;
export const DEFAULT_REPORT_MONTHS: ReportMonthWindow = 6;

export function parseReportTab(value: string | undefined): ReportTab {
  if (value && (REPORT_TABS as readonly string[]).includes(value)) {
    return value as ReportTab;
  }
  return DEFAULT_REPORT_TAB;
}

export function parseReportDays(value: string | undefined): ReportDayWindow {
  const parsed = Number(value);
  if ((REPORT_DAY_WINDOWS as readonly number[]).includes(parsed)) {
    return parsed as ReportDayWindow;
  }
  return DEFAULT_REPORT_DAYS;
}

export function parseReportMonths(
  value: string | undefined,
): ReportMonthWindow {
  const parsed = Number(value);
  if ((REPORT_MONTH_WINDOWS as readonly number[]).includes(parsed)) {
    return parsed as ReportMonthWindow;
  }
  return DEFAULT_REPORT_MONTHS;
}
