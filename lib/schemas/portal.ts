import { z } from "zod";

import { isValidCountryCode } from "../countries";

// Fields a member may edit for themselves from the portal. Identity fields
// (name, date of birth, status, photo, notes, medical) are deliberately not
// editable here — staff manage those.

const optionalString = z
  .string()
  .trim()
  .optional()
  .default("")
  .transform((value) => (value.length > 0 ? value : null));

const optionalEmail = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine((value) => value.length === 0 || z.email().safeParse(value).success, {
    message: "Enter a valid email address",
  })
  .transform((value) => (value.length > 0 ? value.toLowerCase() : null));

export const portalContactSchema = z.object({
  email: optionalEmail,
  phone: optionalString,
  addressLine: optionalString,
  city: optionalString,
  state: optionalString,
  postcode: optionalString,
  country: z
    .string()
    .optional()
    .default("")
    .transform((value) => {
      const upper = value.trim().toUpperCase();
      return isValidCountryCode(upper) ? upper : null;
    }),
  emergencyContactName: optionalString,
  emergencyContactPhone: optionalString,
  guardianName: optionalString,
  guardianEmail: optionalEmail,
  guardianPhone: optionalString,
  guardianRelationship: optionalString,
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
  studentId: z.string().trim().min(1),
  documentId: z.string().trim().min(1),
  signedByName: z.string().trim().min(1).max(60),
  // Reject a missing/empty version before coercion — z.coerce would otherwise
  // turn "" or null into version 0 and silently sign the wrong version.
  activeVersion: activeVersionSchema,
});

export type PortalAgreementSignInput = z.infer<
  typeof portalAgreementSignSchema
>;
