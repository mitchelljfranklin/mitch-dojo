"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { requirePermission, getCurrentUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { createCourse, deleteCourse, updateCourse } from "@/lib/db/courses";
import { setSessionStatus } from "@/lib/db/sessions";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getField } from "@/lib/utils";
import { courseFormSchema } from "@/lib/schemas/course";
import { Prisma } from "../../prisma/generated/prisma/client";
import {
  isPrismaForeignKeyError,
  isPrismaNotFoundError,
} from "@/lib/prisma-errors";

export type CourseFormState =
  | { error: string; fieldErrors?: Record<string, string> }
  | { ok: true; message: string }
  | undefined;

function courseValidationError(
  issues: { path: readonly PropertyKey[]; message: string }[],
  translate: (key: string) => string,
): { error: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (typeof field !== "string" || field in fieldErrors) continue;
    fieldErrors[field] =
      field === "name"
        ? translate("nameRequired")
        : field === "locationId"
          ? translate("locationRequired")
          : field === "disciplineId"
            ? translate("disciplineRequired")
            : field === "trainingTimes"
              ? translate("timesInvalid")
              : translate("invalid");
  }
  return { error: translate("invalid"), fieldErrors };
}

function parseCourseInput(formData: FormData) {
  const rawSlots: {
    weekday: string;
    startTime: string;
    endTime: string;
    trialBookable: boolean;
    capacity: string;
  }[] = [];
  const weekdays = formData.getAll("slotWeekday").map(String);
  const starts = formData.getAll("slotStartTime").map(String);
  const ends = formData.getAll("slotEndTime").map(String);
  const trialBookable = formData.getAll("slotTrialBookable").map(String);
  const capacities = formData.getAll("slotCapacity").map(String);
  for (let i = 0; i < Math.min(starts.length, ends.length); i++) {
    if (!starts[i] && !ends[i]) continue;
    rawSlots.push({
      weekday: weekdays[i] ?? "",
      startTime: starts[i] ?? "",
      endTime: ends[i] ?? "",
      // Radix checkboxes post no native value; the hidden twin posts
      // "on"/"off" per row. "off" (or absent) means opted out.
      trialBookable: trialBookable[i] === "on",
      capacity: capacities[i] ?? "",
    });
  }

  // Identical repeated rows collapse; conflicting rows (same day + start,
  // different end) are left for the schema/DB to reject with a clear error.
  const seenSlots = new Set<string>();
  const slots = rawSlots.filter((slot) => {
    const key = `${slot.weekday}|${slot.startTime}|${slot.endTime}`;
    if (seenSlots.has(key)) return false;
    seenSlots.add(key);
    return true;
  });

  return courseFormSchema.safeParse({
    name: getField(formData, "name"),
    description: getField(formData, "description"),
    locationId: getField(formData, "locationId"),
    disciplineId: getField(formData, "disciplineId"),
    trainerId: getField(formData, "trainerId"),
    isActive: getField(formData, "isActive") === "on",
    trainingTimes: slots,
  });
}

function isDuplicateSlotError(error: unknown): boolean {
  return (
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002") ||
    (error instanceof Error &&
      error.message.includes("weekly slot with that day and start time"))
  );
}

export async function createCourseAction(
  previousState: CourseFormState,
  formData: FormData,
): Promise<CourseFormState> {
  await requirePermission(PERMISSIONS.CLASSES_EDIT);
  const translate = await getTranslations("Classes.errors");

  const parsed = parseCourseInput(formData);
  if (!parsed.success) {
    return courseValidationError(parsed.error.issues, translate);
  }

  let courseId: string;
  try {
    courseId = await createCourse(parsed.data);
  } catch (error: unknown) {
    if (isDuplicateSlotError(error)) {
      return {
        error: translate("duplicateSlot"),
        fieldErrors: { trainingTimes: translate("duplicateSlot") },
      };
    }
    if (isPrismaForeignKeyError(error)) {
      return { error: translate("invalid") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(user.id, AUDIT_ACTIONS.CREATE_COURSE, "Course", courseId);
  }
  // No revalidatePath: this feeds useActionState — the redirect target is
  // force-dynamic (see AGENTS.md).
  redirect(`/classes/${courseId}?created=1`);
}

export async function updateCourseAction(
  previousState: CourseFormState,
  formData: FormData,
): Promise<CourseFormState> {
  await requirePermission(PERMISSIONS.CLASSES_EDIT);
  const translate = await getTranslations("Classes.errors");
  const courseId = getField(formData, "courseId");

  const parsed = parseCourseInput(formData);
  if (!parsed.success) {
    return courseValidationError(parsed.error.issues, translate);
  }

  try {
    await updateCourse(courseId, parsed.data);
  } catch (error: unknown) {
    if (isDuplicateSlotError(error)) {
      return {
        error: translate("duplicateSlot"),
        fieldErrors: { trainingTimes: translate("duplicateSlot") },
      };
    }
    if (isPrismaNotFoundError(error)) {
      return { error: translate("notFound") };
    }
    if (isPrismaForeignKeyError(error)) {
      return { error: translate("invalid") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(user.id, AUDIT_ACTIONS.UPDATE_COURSE, "Course", courseId);
  }
  // No revalidatePath: this feeds useActionState — the client refreshes via
  // useActionFeedback (see AGENTS.md).
  return { ok: true, message: translate("updated") };
}

export async function deleteCourseAction(formData: FormData) {
  await requirePermission(PERMISSIONS.CLASSES_EDIT);
  const errors = await getTranslations("Classes.errors");
  const courseId = getField(formData, "courseId");

  try {
    await deleteCourse(courseId);
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      error.message.includes("attendance history")
    ) {
      redirect(
        `/classes/${encodeURIComponent(courseId)}?courseError=${encodeURIComponent(
          errors("hasAttendance"),
        )}`,
      );
    }
    if (error instanceof Error && error.message.includes("not found")) {
      redirect(
        `/classes?courseError=${encodeURIComponent(errors("notFound"))}`,
      );
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(user.id, AUDIT_ACTIONS.DELETE_COURSE, "Course", courseId);
  }
  redirect("/classes");
}

export async function setSessionStatusAction(formData: FormData) {
  await requirePermission(PERMISSIONS.CLASSES_EDIT);
  const sessionId = getField(formData, "sessionId");
  const courseId = getField(formData, "courseId");
  const status =
    getField(formData, "status") === "CANCELLED" ? "CANCELLED" : "SCHEDULED";

  try {
    await setSessionStatus(sessionId, status);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) return;
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SESSION_STATUS,
      "Course",
      courseId,
      {
        sessionId,
        status,
      },
    );
  }
  revalidatePath(`/classes/${courseId}`);
}
