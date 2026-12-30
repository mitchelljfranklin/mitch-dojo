import { z } from "zod";

import { ID_MAX_LENGTH } from "@/lib/schemas/limits";
import { isValidIsoDateString } from "@/lib/utils";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .default("")
    .transform((value) => (value.length > 0 ? value : null));

const optionalDate = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine((value) => value.length === 0 || isValidIsoDateString(value), {
    message: "Enter a valid date (YYYY-MM-DD)",
  })
  .transform((value) => (value.length > 0 ? value : null));

export const verificationTypeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(80, "Keep the name to 80 characters or fewer"),
  description: optionalText(1000),
  required: z.boolean().default(false),
  requiresExpiry: z.boolean().default(false),
  defaultValidityMonths: z
    .union([z.literal(""), z.coerce.number().int().min(1).max(120)])
    .optional()
    .default("")
    .transform((value) => (value === "" ? null : value)),
  isActive: z.boolean().default(true),
  sortOrder: z
    .union([z.literal(""), z.coerce.number().int().min(0).max(9999)])
    .optional()
    .default("")
    .transform((value) => (value === "" ? null : value)),
});

export type VerificationTypeInput = z.infer<typeof verificationTypeSchema>;

export const verificationRecordSchema = z.object({
  trainerId: z.string().min(1).max(ID_MAX_LENGTH),
  typeId: z.string().min(1).max(ID_MAX_LENGTH),
  referenceNumber: optionalText(120),
  issuedAt: optionalDate,
  expiresAt: optionalDate,
  notes: optionalText(2000),
});

export type VerificationRecordInput = z.infer<typeof verificationRecordSchema>;
