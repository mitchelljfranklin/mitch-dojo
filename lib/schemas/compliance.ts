import { z } from "zod";

export const COMPLIANCE_STATUS_FILTERS = [
  "all",
  "outstanding",
  "compliant",
  "re_sign",
] as const;

export type ComplianceStatusFilter = (typeof COMPLIANCE_STATUS_FILTERS)[number];

export function parseComplianceStatusFilter(
  value: string | undefined,
): ComplianceStatusFilter {
  return COMPLIANCE_STATUS_FILTERS.find((filter) => filter === value) ?? "all";
}

export const COMPLIANCE_CELL_STATES = [
  "signed",
  "re_sign",
  "unsigned",
] as const;

export type ComplianceCellState = (typeof COMPLIANCE_CELL_STATES)[number];

export const complianceReminderSelectionSchema = z.object({
  studentIds: z.array(z.string().trim().min(1).max(64)).min(1).max(200),
});

export type ComplianceReminderSelection = z.infer<
  typeof complianceReminderSelectionSchema
>;
