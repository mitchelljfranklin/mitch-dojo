import { z } from "zod";

import { calendarDateUtcStart } from "@/lib/calendar-date";
import {
  EMAIL_MAX_LENGTH,
  ID_MAX_LENGTH,
  NAME_MAX_LENGTH,
  NOTES_MAX_LENGTH,
  PHONE_MAX_LENGTH,
} from "@/lib/schemas/limits";
import { isValidIsoDateString } from "@/lib/utils";

import { isValidCountryCode } from "../countries";

export const STUDENT_STATUSES = [
  "TRIAL",
  "ACTIVE",
  "INACTIVE",
  "ALUMNI",
] as const;

export type StudentStatus = (typeof STUDENT_STATUSES)[number];

// List filters arrive as free-form search params. Only exact status codes are
// forwarded to the database; anything else — including the select's display
// sentinel or a hand-edited URL — means "no status filter".
export function parseStudentStatus(
  value: string | undefined,
): StudentStatus | undefined {
  return STUDENT_STATUSES.find((status) => status === value);
}

// Saved one-click segments above the students list. "new" is based on joinedAt
// within the current calendar month regardless of status; "at-risk" mirrors
// the analytics retention predicate (ACTIVE, no trained attendance in 14 days).
export const STUDENT_SEGMENTS = [
  "all",
  "active",
  "trial",
  "new",
  "at-risk",
] as const;

export type StudentSegment = (typeof STUDENT_SEGMENTS)[number];

export function parseStudentSegment(value: string | undefined): StudentSegment {
  return STUDENT_SEGMENTS.find((segment) => segment === value) ?? "all";
}

export const STUDENT_DETAIL_TABS = [
  "overview",
  "attendance",
  "belts",
  "agreements",
  "incidents",
  "notes",
] as const;

export type StudentDetailTab = (typeof STUDENT_DETAIL_TABS)[number];

export function parseStudentDetailTab(
  value: string | undefined,
): StudentDetailTab {
  return STUDENT_DETAIL_TABS.find((tab) => tab === value) ?? "overview";
}

export const STUDENT_STATUS_LABELS: Record<
  (typeof STUDENT_STATUSES)[number],
  string
> = {
  TRIAL: "Trial",
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  ALUMNI: "Alumni",
};

// Guardian-relationship presets for the student form and the public booking
// page. Free text is not offered on the public form (keep it structured);
// the API/import paths accept any string.
export const GUARDIAN_RELATIONSHIPS = [
  "Mother",
  "Father",
  "Parent",
  "Step-parent",
  "Grandparent",
  "Sibling",
  "Aunt/Uncle",
  "Legal guardian",
  "Carer",
  "Other",
] as const;

export type GuardianRelationship = (typeof GUARDIAN_RELATIONSHIPS)[number];

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .default("")
    .transform((value) => (value.length > 0 ? value : null));

const optionalEmail = z
  .string()
  .trim()
  .max(EMAIL_MAX_LENGTH, "Email address is too long")
  .optional()
  .default("")
  .refine((value) => value.length === 0 || z.email().safeParse(value).success, {
    message: "Enter a valid email address",
  })
  .transform((value) => (value.length > 0 ? value.toLowerCase() : null));

const optionalDate = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine((value) => value.length === 0 || isValidIsoDateString(value), {
    message: "Enter a valid date (YYYY-MM-DD)",
  })
  .transform((value) =>
    value.length > 0 ? calendarDateUtcStart(value) : null,
  );

export const studentBaseSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, "First name is required")
    .max(NAME_MAX_LENGTH, "First name is too long"),
  lastName: z
    .string()
    .trim()
    .min(1, "Last name is required")
    .max(NAME_MAX_LENGTH, "Last name is too long"),
  email: optionalEmail,
  phone: optionalText(PHONE_MAX_LENGTH),
  dateOfBirth: optionalDate,
  emergencyContactName: optionalText(NAME_MAX_LENGTH),
  emergencyContactPhone: optionalText(PHONE_MAX_LENGTH),
  guardianName: optionalText(NAME_MAX_LENGTH),
  guardianEmail: optionalEmail,
  guardianPhone: optionalText(PHONE_MAX_LENGTH),
  guardianRelationship: optionalText(NAME_MAX_LENGTH),
  // Optional family grouping (undefined = not provided).
  householdId: z.string().trim().max(ID_MAX_LENGTH).optional(),
  // PHI — free text per prompt. Visibility is permission-gated upstream.
  medicalMedications: optionalText(NOTES_MAX_LENGTH),
  medicalConditions: optionalText(NOTES_MAX_LENGTH),
  medicalInjuries: optionalText(NOTES_MAX_LENGTH),
  addressLine: optionalText(200),
  city: optionalText(100),
  state: optionalText(100),
  postcode: optionalText(20),
  // Stored as an ISO 3166-1 alpha-2 code (validated); empty → null.
  country: z
    .string()
    .max(100)
    .optional()
    .default("")
    .transform((value) => {
      const upper = value.trim().toUpperCase();
      return isValidCountryCode(upper) ? upper : null;
    }),
  status: z.enum(STUDENT_STATUSES).default("TRIAL"),
  notes: optionalText(NOTES_MAX_LENGTH),
  locationIds: z
    .array(z.string().max(ID_MAX_LENGTH))
    .min(1, "Assign the student to at least one location")
    .max(100),
  primaryLocationId: z
    .string()
    .min(1, "Choose a primary (home) dojo")
    .max(ID_MAX_LENGTH),
  // The staff form requires a discipline; CSV import intentionally does not
  // (the link is assigned later via attendance/belt backfill or manually).
  disciplineIds: z.array(z.string().max(ID_MAX_LENGTH)).max(100),
});

const requiresPrimaryLocation = (data: {
  locationIds: string[];
  primaryLocationId: string;
}) => data.locationIds.includes(data.primaryLocationId);

const PRIMARY_LOCATION_REFINE = {
  message: "The primary dojo must be one of the assigned locations",
  path: ["primaryLocationId"] as string[],
};

export const studentSchema = studentBaseSchema
  .extend({
    disciplineIds: z
      .array(z.string().max(ID_MAX_LENGTH))
      .min(1, "Assign the student to at least one discipline")
      .max(100),
  })
  .refine(requiresPrimaryLocation, PRIMARY_LOCATION_REFINE);

// CSV import has no discipline column, so empty discipline links are valid.
export const studentImportSchema = studentBaseSchema.refine(
  requiresPrimaryLocation,
  PRIMARY_LOCATION_REFINE,
);

export type StudentInput = z.infer<typeof studentSchema>;

// Medical PHI is gated by students:medical. Without it the form renders no
// medical inputs, so writing the parsed (empty → null) values would erase
// stored PHI. This applies that gate on the WRITE side: editors without the
// permission get the existing values preserved (or null on create), and any
// crafted submission of PHI is ignored. Pure and unit-tested.
export function applyMedicalPermission(
  input: StudentInput,
  existing: {
    medicalMedications: string | null;
    medicalConditions: string | null;
    medicalInjuries: string | null;
  } | null,
  canEditMedical: boolean,
): StudentInput {
  if (canEditMedical) {
    return input;
  }
  return {
    ...input,
    medicalMedications: existing?.medicalMedications ?? null,
    medicalConditions: existing?.medicalConditions ?? null,
    medicalInjuries: existing?.medicalInjuries ?? null,
  };
}

// Disciplines being unlinked from a student that already carry awarded belt
// history. The edit form warns and the action requires explicit confirmation.
export function findRemovedDisciplinesWithHistory(
  existingDisciplineIds: string[],
  incomingDisciplineIds: string[],
  historyDisciplineIds: string[],
): string[] {
  const incoming = new Set(incomingDisciplineIds);
  const history = new Set(historyDisciplineIds);
  return existingDisciplineIds.filter(
    (disciplineId) => history.has(disciplineId) && !incoming.has(disciplineId),
  );
}

export const studentCsvRowSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, "First name is required")
    .max(NAME_MAX_LENGTH),
  lastName: z
    .string()
    .trim()
    .min(1, "Last name is required")
    .max(NAME_MAX_LENGTH),
  email: z
    .string()
    .trim()
    .max(EMAIL_MAX_LENGTH)
    .optional()
    .default("")
    .refine(
      (value) => value.length === 0 || z.email().safeParse(value).success,
      {
        message: "Enter a valid email address",
      },
    )
    .transform((value) => value.toLowerCase()),
  phone: z.string().trim().max(PHONE_MAX_LENGTH).optional().default(""),
  dateOfBirth: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((value) => value.length === 0 || isValidIsoDateString(value), {
      message: "Enter a valid date (YYYY-MM-DD)",
    }),
  emergencyContactName: z
    .string()
    .trim()
    .max(NAME_MAX_LENGTH)
    .optional()
    .default(""),
  emergencyContactPhone: z
    .string()
    .trim()
    .max(PHONE_MAX_LENGTH)
    .optional()
    .default(""),
  guardianName: z.string().trim().max(NAME_MAX_LENGTH).optional().default(""),
  guardianEmail: z
    .string()
    .trim()
    .max(EMAIL_MAX_LENGTH)
    .optional()
    .default("")
    .refine(
      (value) => value.length === 0 || z.email().safeParse(value).success,
      {
        message: "Enter a valid email address",
      },
    )
    .transform((value) => value.toLowerCase()),
  guardianPhone: z.string().trim().max(PHONE_MAX_LENGTH).optional().default(""),
  guardianRelationship: z
    .string()
    .trim()
    .max(NAME_MAX_LENGTH)
    .optional()
    .default(""),
  addressLine: z.string().trim().max(200).optional().default(""),
  city: z.string().trim().max(100).optional().default(""),
  state: z.string().trim().max(100).optional().default(""),
  postcode: z.string().trim().max(20).optional().default(""),
  // Accepts the country name or alpha-2 code, case-insensitive.
  country: z.string().trim().max(100).optional().default(""),
  status: z
    .string()
    .trim()
    .max(20)
    .optional()
    .default("")
    .transform((value) => {
      const upper = value.toUpperCase();
      return STUDENT_STATUSES.includes(
        upper as (typeof STUDENT_STATUSES)[number],
      )
        ? upper
        : "TRIAL";
    }),
  notes: z.string().max(NOTES_MAX_LENGTH).optional().default(""),
  // Semicolon-separated location names; must match existing locations.
  locations: z.string().max(2000).optional().default(""),
  primaryLocation: z.string().trim().max(80).optional().default(""),
});

export type StudentCsvRow = z.infer<typeof studentCsvRowSchema>;
