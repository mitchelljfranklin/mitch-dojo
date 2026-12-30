import { z } from "zod";

import {
  EMAIL_MAX_LENGTH,
  ID_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PHONE_MAX_LENGTH,
} from "@/lib/schemas/limits";
import { isValidCountryCode } from "../countries";

// Fields a member may edit for themselves from the portal. Identity fields
// (name, date of birth, status, photo, notes, medical) are deliberately not
// editable here — staff manage those.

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

export const portalContactSchema = z.object({
  email: optionalEmail,
  phone: optionalText(PHONE_MAX_LENGTH),
  addressLine: optionalText(200),
  city: optionalText(100),
  state: optionalText(100),
  postcode: optionalText(20),
  country: z
    .string()
    .max(100)
    .optional()
    .default("")
    .transform((value) => {
      const upper = value.trim().toUpperCase();
      return isValidCountryCode(upper) ? upper : null;
    }),
  emergencyContactName: optionalText(NAME_MAX_LENGTH),
  emergencyContactPhone: optionalText(PHONE_MAX_LENGTH),
  guardianName: optionalText(NAME_MAX_LENGTH),
  guardianEmail: optionalEmail,
  guardianPhone: optionalText(PHONE_MAX_LENGTH),
  guardianRelationship: optionalText(NAME_MAX_LENGTH),
});

export type PortalContactInput = z.infer<typeof portalContactSchema>;

export const portalPreferencesSchema = z.object({
  // Unchecked boxes are absent from FormData — absent means opted in.
  emailOptOut: z.boolean().default(false),
});

export type PortalPreferencesInput = z.infer<typeof portalPreferencesSchema>;

const activeVersionSchema = z.preprocess((value) => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === "string") {
    return value.trim() === "" ? undefined : value;
  }
  return undefined;
}, z.coerce.number().int().min(0));

export const portalAgreementSignSchema = z.object({
  studentId: z.string().trim().min(1).max(ID_MAX_LENGTH),
  documentId: z.string().trim().min(1).max(ID_MAX_LENGTH),
  signedByName: z.string().trim().min(1).max(60),
  // Reject a missing/empty version before coercion — z.coerce would otherwise
  // turn "" or null into version 0 and silently sign the wrong version.
  activeVersion: activeVersionSchema,
});

export type PortalAgreementSignInput = z.infer<
  typeof portalAgreementSignSchema
>;
