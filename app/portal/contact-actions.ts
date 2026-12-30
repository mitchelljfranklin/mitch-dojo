"use server";

import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";

import { getClientIp } from "@/lib/client-ip";
import { rateLimit } from "@/lib/rate-limit";
import { logSystemAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import {
  updatePortalContact,
  updatePortalEmailPreference,
} from "@/lib/db/portal";
import { getPortalAccess, portalAccessHasStudent } from "@/lib/portal-access";
import {
  portalContactSchema,
  portalPreferencesSchema,
} from "@/lib/schemas/portal";
import { getField } from "@/lib/utils";
import { isPrismaNotFoundError } from "@/lib/prisma-errors";

export type PortalContactState = { ok: boolean; message: string } | undefined;

const PORTAL_WRITES_PER_MIN = 10;

// Shared guard: rate limit, then resolve the token and confirm it grants the
// posted student. Returns the validated studentId or an error state.
async function authorizeStudent(
  formData: FormData,
): Promise<{ studentId: string } | { error: PortalContactState }> {
  const translate = await getTranslations("Portal.contact");
  const requestHeaders = await headers();
  const clientIp = getClientIp(requestHeaders);
  if (!rateLimit("portal-write", clientIp, PORTAL_WRITES_PER_MIN)) {
    return {
      error: {
        ok: false,
        message: translate("rateLimited"),
      },
    };
  }

  const access = await getPortalAccess();
  const studentId = getField(formData, "studentId");
  if (!access || !studentId || !portalAccessHasStudent(access, studentId)) {
    return {
      error: {
        ok: false,
        message: translate("expired"),
      },
    };
  }
  return { studentId };
}

export async function updatePortalContactAction(
  _previousState: PortalContactState,
  formData: FormData,
): Promise<PortalContactState> {
  const translate = await getTranslations("Portal.contact");
  const authorized = await authorizeStudent(formData);
  if ("error" in authorized) return authorized.error;
  const { studentId } = authorized;

  const parsed = portalContactSchema.safeParse({
    email: getField(formData, "email"),
    phone: getField(formData, "phone"),
    addressLine: getField(formData, "addressLine"),
    city: getField(formData, "city"),
    state: getField(formData, "state"),
    postcode: getField(formData, "postcode"),
    country: getField(formData, "country"),
    emergencyContactName: getField(formData, "emergencyContactName"),
    emergencyContactPhone: getField(formData, "emergencyContactPhone"),
    guardianName: getField(formData, "guardianName"),
    guardianEmail: getField(formData, "guardianEmail"),
    guardianPhone: getField(formData, "guardianPhone"),
    guardianRelationship: getField(formData, "guardianRelationship"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: translate("invalid"),
    };
  }

  try {
    await updatePortalContact(studentId, parsed.data);
  } catch (error: unknown) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return { ok: false, message: translate("emailTaken") };
    }
    if (isPrismaNotFoundError(error)) {
      return { ok: false, message: translate("expired") };
    }
    throw error;
  }
  await logSystemAudit(
    AUDIT_ACTIONS.UPDATE_PORTAL_CONTACT,
    "Student",
    studentId,
    { method: "PORTAL" },
  );
  return { ok: true, message: translate("saved") };
}

export async function updatePortalPreferencesAction(
  _previousState: PortalContactState,
  formData: FormData,
): Promise<PortalContactState> {
  const translate = await getTranslations("Portal.preferences");
  const authorized = await authorizeStudent(formData);
  if ("error" in authorized) return authorized.error;
  const { studentId } = authorized;

  const parsed = portalPreferencesSchema.safeParse({
    emailOptOut: getField(formData, "emailOptOut") === "on",
  });
  if (!parsed.success) {
    return { ok: false, message: translate("invalid") };
  }

  try {
    await updatePortalEmailPreference(studentId, parsed.data.emailOptOut);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      return { ok: false, message: translate("expired") };
    }
    throw error;
  }
  await logSystemAudit(
    AUDIT_ACTIONS.UPDATE_EMAIL_PREFERENCE,
    "Student",
    studentId,
    { method: "PORTAL", emailOptOut: parsed.data.emailOptOut },
  );
  return { ok: true, message: translate("saved") };
}
