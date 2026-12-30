import { z } from "zod";

import { ID_MAX_LENGTH, NOTES_MAX_LENGTH } from "@/lib/schemas/limits";
import { isValidIsoDateString } from "@/lib/utils";

export const INCIDENT_SEVERITIES = ["MINOR", "MODERATE", "SERIOUS"] as const;

export const INCIDENT_SEVERITY_LABELS: Record<
  (typeof INCIDENT_SEVERITIES)[number],
  string
> = {
  MINOR: "Minor",
  MODERATE: "Moderate",
  SERIOUS: "Serious",
};

export type IncidentSeverityValue = (typeof INCIDENT_SEVERITIES)[number];

export const INCIDENT_STATUSES = ["OPEN", "CLOSED"] as const;

export type IncidentStatusValue = (typeof INCIDENT_STATUSES)[number];

export function parseIncidentStatusFilter(
  value: string | undefined,
): IncidentStatusValue | undefined {
  return INCIDENT_STATUSES.find((status) => status === value);
}

export function parseIncidentSeverity(
  value: string | undefined,
): IncidentSeverityValue | undefined {
  return INCIDENT_SEVERITIES.find((severity) => severity === value);
}

const INCIDENT_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// Occurrence timestamps keep the existing convention: UTC midnight for a
// date-only report, or UTC wall-clock for the optional time-of-day (formatted
// with timeZone: "UTC" everywhere so the dojo wall-clock reads back exactly).
export function incidentHasTime(date: Date): boolean {
  return (
    date.getUTCHours() !== 0 ||
    date.getUTCMinutes() !== 0 ||
    date.getUTCSeconds() !== 0
  );
}

export function combineIncidentOccurredAt(
  date: string,
  time?: string | null,
): Date {
  const trimmed = (time ?? "").trim();
  const safeTime =
    trimmed.length > 0 && INCIDENT_TIME_PATTERN.test(trimmed)
      ? trimmed
      : "00:00";
  return new Date(`${date}T${safeTime}:00.000Z`);
}

export function incidentTimeInputValue(date: Date): string {
  if (!incidentHasTime(date)) return "";
  return `${String(date.getUTCHours()).padStart(2, "0")}:${String(
    date.getUTCMinutes(),
  ).padStart(2, "0")}`;
}

// Sentinel used by the create/edit selects for "no student/location" (Radix
// Select cannot use an empty string value).
export const INCIDENT_NONE = "none";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .default("")
    .transform((value) => (value.length > 0 ? value : null));

const optionalId = z
  .string()
  .trim()
  .max(ID_MAX_LENGTH)
  .optional()
  .default("")
  .transform((value) => (value.length > 0 ? value : null));

export const incidentFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give the report a short title")
    .max(120, "Keep the title to 120 characters or fewer"),
  occurredAt: z
    .string()
    .trim()
    .min(1, "The date is required")
    .refine(isValidIsoDateString, {
      message: "Enter a valid date (YYYY-MM-DD)",
    }),
  occurredTime: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (value) => value.length === 0 || INCIDENT_TIME_PATTERN.test(value),
      {
        message: "Enter a valid time (HH:MM)",
      },
    ),
  studentId: optionalId,
  locationId: optionalId,
  severity: z.enum(INCIDENT_SEVERITIES).default("MINOR"),
  description: z
    .string()
    .trim()
    .min(1, "Describe what happened")
    .max(4000, "Keep the description to 4000 characters or fewer"),
  injuryDescription: optionalText(NOTES_MAX_LENGTH),
  treatmentGiven: optionalText(NOTES_MAX_LENGTH),
  medicalAttentionRequired: z.boolean().default(false),
  actionsTaken: optionalText(NOTES_MAX_LENGTH),
});

export type IncidentFormInput = z.infer<typeof incidentFormSchema>;

export const incidentCloseSchema = z.object({
  closingNote: z
    .string()
    .trim()
    .min(1, "Enter a closing note")
    .max(2000, "Keep the closing note to 2000 characters or fewer"),
});

export type IncidentCloseInput = z.infer<typeof incidentCloseSchema>;
