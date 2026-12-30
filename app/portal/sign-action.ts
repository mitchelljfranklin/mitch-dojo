"use server";

import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";

import { getClientIp } from "@/lib/client-ip";
import { rateLimit } from "@/lib/rate-limit";
import {
  signAgreementViaPortal,
  getAgreementDocumentById,
} from "@/lib/db/agreements";
import { getPortalAccess, portalAccessHasStudent } from "@/lib/portal-access";
import { logSystemAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { portalAgreementSignSchema } from "@/lib/schemas/portal";

export type PortalSignState =
  | { ok: true; message: string }
  | { ok: false; message: string; code?: "versionChanged" }
  | undefined;

const PORTAL_SIGNS_PER_MIN = 10;

// Portal digital signing. The portal token (cookie, set by the portal page)
// authorises the write — no staff user involved. Rate-limited per IP. The
// submitted activeVersion pins the signature to the text the member read; if
// the document moved on since the sheet opened, signing is refused.
export async function signPortalAgreementAction(
  _previousState: PortalSignState,
  formData: FormData,
): Promise<PortalSignState> {
  const translate = await getTranslations("Portal.sign");
  const requestHeaders = await headers();
  const clientIp = getClientIp(requestHeaders);
  if (!rateLimit("portal-sign", clientIp, PORTAL_SIGNS_PER_MIN)) {
    return {
      ok: false,
      message: translate("rateLimited"),
    };
  }

  const access = await getPortalAccess();
  const parsed = portalAgreementSignSchema.safeParse({
    studentId: formData.get("studentId"),
    documentId: formData.get("documentId"),
    signedByName: formData.get("signedByName"),
    activeVersion: formData.get("activeVersion"),
  });
  if (!access || !parsed.success) {
    return {
      ok: false,
      message: translate("incomplete"),
    };
  }
  const { studentId, documentId, signedByName, activeVersion } = parsed.data;
  if (!portalAccessHasStudent(access, studentId)) {
    return {
      ok: false,
      message: translate("expired"),
    };
  }

  const confirmed = formData.get("confirmed") === "on";
  if (!confirmed) {
    return {
      ok: false,
      message: translate("incomplete"),
    };
  }

  const document = await getAgreementDocumentById(documentId);
  if (!document || !document.enabled) {
    return { ok: false, message: translate("unavailable") };
  }
  if (document.version !== activeVersion) {
    return {
      ok: false,
      message: translate("versionChanged"),
      code: "versionChanged",
    };
  }

  let outcome: Awaited<ReturnType<typeof signAgreementViaPortal>>;
  try {
    outcome = await signAgreementViaPortal({
      studentId,
      documentId,
      signedByName,
      expectedVersion: activeVersion,
    });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.message === "Document not found." ||
        error.message.includes("Record to update not found") ||
        error.message.includes("Foreign key constraint"))
    ) {
      return { ok: false, message: translate("unavailable") };
    }
    throw error;
  }
  if (outcome === "unavailable") {
    return { ok: false, message: translate("unavailable") };
  }
  if (outcome !== "signed") {
    return {
      ok: false,
      message: translate("versionChanged"),
      code: "versionChanged",
    };
  }
  await logSystemAudit(AUDIT_ACTIONS.RECORD_AGREEMENT, "Student", studentId, {
    documentId,
    method: "PORTAL",
    documentTitle: document.title,
    version: activeVersion,
  });

  return { ok: true, message: translate("signed", { name: signedByName }) };
}
