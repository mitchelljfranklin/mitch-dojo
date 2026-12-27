import { describe, expect, it } from "vitest";

import {
  COMPLIANCE_STATUS_FILTERS,
  complianceReminderSelectionSchema,
  parseComplianceStatusFilter,
} from "./compliance";

describe("parseComplianceStatusFilter", () => {
  it("accepts known filters and falls back to all", () => {
    for (const filter of COMPLIANCE_STATUS_FILTERS) {
      expect(parseComplianceStatusFilter(filter)).toBe(filter);
    }
    expect(parseComplianceStatusFilter("bogus")).toBe("all");
    expect(parseComplianceStatusFilter(undefined)).toBe("all");
  });
});

describe("complianceReminderSelectionSchema", () => {
  it("requires at least one valid student id", () => {
    expect(
      complianceReminderSelectionSchema.safeParse({ studentIds: [] }).success,
    ).toBe(false);
    expect(
      complianceReminderSelectionSchema.safeParse({
        studentIds: ["student-1"],
      }).success,
    ).toBe(true);
    expect(
      complianceReminderSelectionSchema.safeParse({
        studentIds: ["  "],
      }).success,
    ).toBe(false);
  });
});
