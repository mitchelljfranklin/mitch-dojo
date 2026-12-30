import { z } from "zod";

import { EMAIL_MAX_LENGTH } from "@/lib/schemas/limits";

export const HOUSEHOLD_PORTAL_STATES = [
  "all",
  "linked",
  "pending",
  "none",
] as const;

export type HouseholdPortalState = (typeof HOUSEHOLD_PORTAL_STATES)[number];

export function parseHouseholdPortalState(
  value: string | undefined,
): HouseholdPortalState {
  return HOUSEHOLD_PORTAL_STATES.find((state) => state === value) ?? "all";
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .default("")
    .transform((value) => (value.length > 0 ? value : null));

export const householdSchema = z.object({
  name: z.string().trim().min(1).max(80),
  contactName: optionalText(80),
  contactEmail: z
    .string()
    .trim()
    .max(EMAIL_MAX_LENGTH, "Email address is too long")
    .optional()
    .default("")
    .refine(
      (value) => value.length === 0 || z.email().safeParse(value).success,
      {
        message: "Enter a valid email address",
      },
    )
    .transform((value) => (value.length > 0 ? value : null)),
  contactPhone: optionalText(40),
  notes: optionalText(2000),
  studentIds: z
    .array(z.string().trim().min(1).max(64))
    .max(200)
    .optional()
    .default([]),
});

export type HouseholdInputData = z.infer<typeof householdSchema>;
