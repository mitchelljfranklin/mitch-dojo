"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import { requirePermission, getCurrentUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { AUDIT_ACTIONS, logAudit } from "@/lib/db/audit";
import {
  createCalendarBreak,
  deleteCalendarBreak,
  previewCalendarBreakImpact,
  updateCalendarBreak,
  type CalendarBreakImpact,
} from "@/lib/db/location-breaks";
import {
  calendarBreakIdSchema,
  calendarBreakImpactSchema,
  calendarBreakSchema,
} from "@/lib/schemas/location-break";
import { getField } from "@/lib/utils";
import { Prisma } from "../../prisma/generated/prisma/client";

export type CalendarBreakActionState =
  { error: string } | { ok: true; message: string } | undefined;

function parseBreakInput(formData: FormData) {
  return calendarBreakSchema.safeParse({
    name: getField(formData, "name"),
    locationId: getField(formData, "locationId"),
    startDate: getField(formData, "startDate"),
    endDate: getField(formData, "endDate"),
    notes: getField(formData, "notes"),
  });
}

function isUnknownLocation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2003"
  );
}

function isNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  );
}

export type CalendarBreakImpactResult =
  { ok: true; impact: CalendarBreakImpact } | { error: string };

// Read-only preview used by the break sheet — never mutates sessions or breaks.
export async function previewCalendarBreakImpactAction(input: {
  breakId?: string | null;
  locationId?: string | null;
  startDate: string;
  endDate: string;
}): Promise<CalendarBreakImpactResult> {
  await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.breaks.errors");
  const parsed = calendarBreakImpactSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message;
    if (issue === "endBeforeStart") {
      return { error: translate("endBeforeStart") };
    }
    return { error: translate("invalidDate") };
  }
  const impact = await previewCalendarBreakImpact(parsed.data);
  return { ok: true, impact };
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md); the client
// refreshes via useActionFeedback after the sheet closes.
export async function createCalendarBreakAction(
  previousState: CalendarBreakActionState,
  formData: FormData,
): Promise<CalendarBreakActionState> {
  await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.breaks.errors");

  const parsed = parseBreakInput(formData);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message;
    if (issue === "invalidDate") return { error: translate("invalidDate") };
    if (issue === "endBeforeStart") {
      return { error: translate("endBeforeStart") };
    }
    return { error: translate("invalid") };
  }

  let createdId: string;
  try {
    createdId = await createCalendarBreak(parsed.data);
  } catch (error: unknown) {
    if (isUnknownLocation(error))
      return { error: translate("unknownLocation") };
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.CREATE_CALENDAR_BREAK,
      "CalendarBreak",
      createdId,
      {
        name: parsed.data.name,
        locationId: parsed.data.locationId,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
      },
    );
  }
  return { ok: true, message: translate("created") };
}

export async function updateCalendarBreakAction(
  previousState: CalendarBreakActionState,
  formData: FormData,
): Promise<CalendarBreakActionState> {
  await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.breaks.errors");
  const idParsed = calendarBreakIdSchema.safeParse({
    breakId: getField(formData, "breakId"),
  });
  if (!idParsed.success) {
    return { error: translate("invalid") };
  }
  const breakId = idParsed.data.breakId;

  const parsed = parseBreakInput(formData);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message;
    if (issue === "invalidDate") return { error: translate("invalidDate") };
    if (issue === "endBeforeStart") {
      return { error: translate("endBeforeStart") };
    }
    return { error: translate("invalid") };
  }

  try {
    await updateCalendarBreak(breakId, parsed.data);
  } catch (error: unknown) {
    if (isUnknownLocation(error))
      return { error: translate("unknownLocation") };
    if (isNotFound(error)) {
      return { error: translate("notFound") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_CALENDAR_BREAK,
      "CalendarBreak",
      breakId,
      {
        name: parsed.data.name,
        locationId: parsed.data.locationId,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
      },
    );
  }
  return { ok: true, message: translate("updated") };
}

export async function deleteCalendarBreakAction(formData: FormData) {
  await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const idParsed = calendarBreakIdSchema.safeParse({
    breakId: getField(formData, "breakId"),
  });
  if (!idParsed.success) return;
  const breakId = idParsed.data.breakId;

  const deleted = await deleteCalendarBreak(breakId);
  if (!deleted) return;

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.DELETE_CALENDAR_BREAK,
      "CalendarBreak",
      breakId,
    );
  }
  revalidatePath("/admin/breaks");
}
