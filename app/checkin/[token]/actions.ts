"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { getClientIp } from "@/lib/client-ip";
import {
  checkInStudent,
  getLocationIdByCheckinToken,
  undoCheckinStudent,
} from "@/lib/db/checkin";
import { rateLimit } from "@/lib/rate-limit";

const CHECKIN_ATTEMPTS_PER_MIN = 20;

export type CheckinActionResult =
  | {
      outcome: "ok";
      checkedInAt: string;
      source: string;
      canUndo: boolean;
    }
  | { outcome: "undone" }
  | {
      outcome: "rate" | "not_found" | "manual" | "not_allowed" | "error";
    };

// Public check-in write. Called directly from the client roster so the tap
// can show an instant confirmation; a suspended membership or unsigned
// agreement redirects back with an error flag the page displays.
export async function checkInAction(
  formData: FormData,
): Promise<CheckinActionResult> {
  const token = String(formData.get("token") ?? "");
  const sessionId = String(formData.get("sessionId") ?? "");
  const studentId = String(formData.get("studentId") ?? "");
  const kiosk = formData.get("kiosk") === "1";
  const kioskQuery = kiosk ? "&kiosk=1" : "";

  const requestHeaders = await headers();
  const clientIp = getClientIp(requestHeaders);
  if (!rateLimit("checkin-action", clientIp, CHECKIN_ATTEMPTS_PER_MIN)) {
    return { outcome: "rate" };
  }

  const locationId = await getLocationIdByCheckinToken(token);
  if (!locationId) return { outcome: "not_found" };

  const result = await checkInStudent(locationId, sessionId, studentId);
  if (result.outcome === "suspended") {
    redirect(`/checkin/${token}?error=suspended${kioskQuery}`);
  }
  if (result.outcome === "agreements") {
    redirect(`/checkin/${token}?error=agreements${kioskQuery}`);
  }
  if (result.outcome === "not_found") return { outcome: "not_found" };
  if (result.outcome === "manual") return { outcome: "manual" };

  revalidatePath(`/checkin/${token}`);
  return {
    outcome: "ok",
    checkedInAt: result.markedAt,
    source: result.source,
    canUndo: result.canUndo,
  };
}

// Guarded undo for a kiosk-created check-in (source CHECKIN, PRESENT, inside
// the short undo window). Staff marks are refused server-side.
export async function undoCheckinAction(
  formData: FormData,
): Promise<CheckinActionResult> {
  const token = String(formData.get("token") ?? "");
  const sessionId = String(formData.get("sessionId") ?? "");
  const studentId = String(formData.get("studentId") ?? "");

  const requestHeaders = await headers();
  const clientIp = getClientIp(requestHeaders);
  if (!rateLimit("checkin-action", clientIp, CHECKIN_ATTEMPTS_PER_MIN)) {
    return { outcome: "rate" };
  }

  const locationId = await getLocationIdByCheckinToken(token);
  if (!locationId) return { outcome: "not_found" };

  const outcome = await undoCheckinStudent(locationId, sessionId, studentId);
  if (outcome === "ok") {
    revalidatePath(`/checkin/${token}`);
    return { outcome: "undone" };
  }
  return { outcome: outcome === "not_allowed" ? "not_allowed" : "not_found" };
}
