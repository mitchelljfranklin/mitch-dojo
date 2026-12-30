import { z } from "zod";

import { EMAIL_MAX_LENGTH, PHONE_MAX_LENGTH } from "@/lib/schemas/limits";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .default("")
    .transform((value) => (value.length > 0 ? value : null));

export const locationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Location name is required")
    .max(80, "Location name must be 80 characters or fewer"),
  address: optionalText(200),
  phone: optionalText(PHONE_MAX_LENGTH),
  email: z
    .union([
      z.literal(""),
      z.email("Enter a valid email address").max(EMAIL_MAX_LENGTH),
    ])
    .optional()
    .default("")
    .transform((value) => (value.length > 0 ? value : null)),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export type LocationInput = z.infer<typeof locationSchema>;

export const locationIdSchema = z.object({
  locationId: z.string().trim().min(1).max(64),
});
