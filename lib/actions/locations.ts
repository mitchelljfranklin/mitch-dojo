"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { requirePermission, getCurrentUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  createLocation,
  deleteLocation,
  getLocation,
  updateLocation,
} from "@/lib/db/locations";
import { regenerateCheckinToken } from "@/lib/db/checkin";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getField } from "@/lib/utils";
import { locationIdSchema, locationSchema } from "@/lib/schemas/location";
import { isPrismaNotFoundError } from "@/lib/prisma-errors";
import { Prisma } from "../../prisma/generated/prisma/client";

export type LocationActionState =
  { error: string } | { ok: true; message: string } | undefined;

function isUniqueNameError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function isNotFoundError(error: unknown): boolean {
  return (
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025") ||
    (error instanceof Error && error.message.includes("not found"))
  );
}

function deleteLocationErrorKey(
  error: unknown,
):
  | "hasStudents"
  | "hasCourses"
  | "hasSessions"
  | "hasBreaks"
  | "notFound"
  | null {
  if (!(error instanceof Error)) return null;
  if (error.message.includes("has students")) return "hasStudents";
  if (error.message.includes("has courses")) return "hasCourses";
  if (error.message.includes("has class sessions")) return "hasSessions";
  if (error.message.includes("has calendar breaks")) return "hasBreaks";
  if (error.message.includes("not found")) return "notFound";
  return null;
}

function parseLocationInput(formData: FormData) {
  return locationSchema.safeParse({
    name: getField(formData, "name"),
    address: getField(formData, "address"),
    phone: getField(formData, "phone"),
    email: getField(formData, "email"),
    isActive: getField(formData, "isActive") === "on",
    sortOrder: getField(formData, "sortOrder") || "0",
  });
}

function locationErrorRedirect(message: string): never {
  redirect(`/admin/locations?locationError=${encodeURIComponent(message)}`);
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md); the client
// refreshes via useActionFeedback after the sheet closes.
export async function createLocationAction(
  previousState: LocationActionState,
  formData: FormData,
): Promise<LocationActionState> {
  await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.locations.errors");

  const parsed = parseLocationInput(formData);
  if (!parsed.success) {
    return { error: translate("invalid") };
  }

  let location;
  try {
    location = await createLocation(parsed.data);
  } catch (error: unknown) {
    if (isUniqueNameError(error)) {
      return { error: translate("duplicate") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.CREATE_LOCATION,
      "Location",
      location.id,
      { name: parsed.data.name },
    );
  }
  return { ok: true, message: translate("created") };
}

export async function updateLocationAction(
  previousState: LocationActionState,
  formData: FormData,
): Promise<LocationActionState> {
  await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.locations.errors");
  const idParsed = locationIdSchema.safeParse({
    locationId: getField(formData, "locationId"),
  });
  if (!idParsed.success) {
    return { error: translate("invalid") };
  }
  const locationId = idParsed.data.locationId;

  const parsed = parseLocationInput(formData);
  if (!parsed.success) {
    return { error: translate("invalid") };
  }

  try {
    await updateLocation(locationId, parsed.data);
  } catch (error: unknown) {
    if (isUniqueNameError(error)) {
      return { error: translate("duplicate") };
    }
    if (isNotFoundError(error)) {
      return { error: translate("notFound") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_LOCATION,
      "Location",
      locationId,
    );
  }
  return { ok: true, message: translate("updated") };
}

export async function deleteLocationAction(formData: FormData) {
  await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.locations.errors");
  const parsed = locationIdSchema.safeParse({
    locationId: getField(formData, "locationId"),
  });
  if (!parsed.success) {
    locationErrorRedirect(translate("invalid"));
  }
  const locationId = parsed.data.locationId;

  try {
    await deleteLocation(locationId);
  } catch (error: unknown) {
    const errorKey = deleteLocationErrorKey(error);
    if (errorKey) {
      locationErrorRedirect(translate(errorKey));
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.DELETE_LOCATION,
      "Location",
      locationId,
    );
  }
  revalidatePath("/admin/locations");
}

export async function reactivateLocationAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.locations.errors");
  const parsed = locationIdSchema.safeParse({
    locationId: getField(formData, "locationId"),
  });
  if (!parsed.success) {
    locationErrorRedirect(translate("invalid"));
  }

  const existing = await getLocation(parsed.data.locationId);
  if (!existing) {
    locationErrorRedirect(translate("notFound"));
  }

  try {
    await updateLocation(existing.id, {
      name: existing.name,
      address: existing.address,
      phone: existing.phone,
      email: existing.email,
      isActive: true,
      sortOrder: existing.sortOrder,
    });
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      locationErrorRedirect(translate("notFound"));
    }
    throw error;
  }

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.UPDATE_LOCATION,
    "Location",
    existing.id,
    { reactivated: true },
  );
  revalidatePath("/admin/locations");
}

export async function regenerateCheckinTokenAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.locations.errors");
  const parsed = locationIdSchema.safeParse({
    locationId: getField(formData, "locationId"),
  });
  if (!parsed.success) {
    locationErrorRedirect(translate("invalid"));
  }

  const existing = await getLocation(parsed.data.locationId);
  if (!existing) {
    locationErrorRedirect(translate("notFound"));
  }
  if (!existing.isActive) {
    locationErrorRedirect(translate("inactive"));
  }

  try {
    await regenerateCheckinToken(existing.id);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      locationErrorRedirect(translate("notFound"));
    }
    throw error;
  }

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.UPDATE_LOCATION,
    "Location",
    existing.id,
    { action: "checkin-token-regenerated" },
  );
  revalidatePath("/admin/locations");
}
