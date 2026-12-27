import { describe, expect, it } from "vitest";

import {
  parseReportDays,
  parseReportMonths,
  parseReportTab,
} from "@/lib/report-filters";

describe("report filters", () => {
  it("falls back to safe defaults for missing or invalid values", () => {
    expect(parseReportTab(undefined)).toBe("attendance");
    expect(parseReportTab("bogus")).toBe("attendance");
    expect(parseReportDays("999")).toBe(30);
    expect(parseReportDays("abc")).toBe(30);
    expect(parseReportMonths("0")).toBe(6);
    expect(parseReportMonths(undefined)).toBe(6);
  });

  it("accepts allowed windows and tabs", () => {
    expect(parseReportTab("revenue")).toBe("revenue");
    expect(parseReportTab("celebrations")).toBe("celebrations");
    expect(parseReportDays("90")).toBe(90);
    expect(parseReportDays("365")).toBe(365);
    expect(parseReportMonths("3")).toBe(3);
    expect(parseReportMonths("12")).toBe(12);
  });
});
