"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { requirePermission, getCurrentUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  addStudentToGradingEvent,
  closeGradingEvent,
  createGradingEvent,
  listEligibleGradingCandidates,
  markGradingStudentsAbsent,
  resendGradingInvite,
  sendGradingInvites,
  setGradingOutcome,
} from "@/lib/db/gradings";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getEmailLogById } from "@/lib/db/email-log";
import {
  addToGradingSchema,
  bulkAbsentSchema,
  gradingTimeSchema,
  retryGradingInviteSchema,
} from "@/lib/schemas/belt";
import { getField, isValidIsoDateString } from "@/lib/utils";

export type GradingActionState =
  { error: string } | { ok: true; message: string } | undefined;

// Create flows that navigate end with redirect() (FlashToast pattern).
export async function createGradingEventAction(
  _previousState: GradingActionState,
  formData: FormData,
): Promise<GradingActionState> {
  const actor = await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts.gradings");
  const disciplineId = getField(formData, "disciplineId");
  const name = getField(formData, "name").trim();
  const date = getField(formData, "date").trim();
  const time = getField(formData, "time").trim();
  const locationId = getField(formData, "locationId").trim();
  const notes = getField(formData, "notes").trim();

  if (name.length === 0) {
    return { error: translate("errors.nameRequired") };
  }
  if (!isValidIsoDateString(date)) {
    return { error: translate("errors.invalidDate") };
  }
  if (!gradingTimeSchema.safeParse(time).success) {
    return { error: translate("errors.invalidTime") };
  }

  const candidates = await listEligibleGradingCandidates(disciplineId);
  if (candidates.length === 0) {
    return { error: translate("errors.noEligible") };
  }

  const { id } = await createGradingEvent({
    disciplineId,
    name,
    date: new Date(date),
    time: time.length > 0 ? time : null,
    locationId:
      locationId.length > 0 && locationId !== "none" ? locationId : null,
    notes: notes.length > 0 ? notes : null,
    createdById: actor.id,
  });

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.CREATE_GRADING_EVENT,
    "GradingEvent",
    id,
    { disciplineId },
  );

  redirect(`/belts/${disciplineId}/gradings/${id}?created=1`);
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function addStudentToGradingAction(
  _previousState: GradingActionState,
  formData: FormData,
): Promise<GradingActionState> {
  const actor = await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts.gradings.addToGrading");
  const parsed = addToGradingSchema.safeParse({
    eventId: getField(formData, "eventId"),
    studentId: getField(formData, "studentId"),
  });
  if (!parsed.success) return { error: translate("errors.invalid") };

  const result = await addStudentToGradingEvent(
    parsed.data.eventId,
    parsed.data.studentId,
  );
  if (result.status !== "added") {
    const key =
      result.status === "not_found"
        ? "notFound"
        : result.status === "not_open"
          ? "notOpen"
          : result.status === "already_added"
            ? "alreadyAdded"
            : "notEligible";
    return { error: translate(`errors.${key}`) };
  }

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.ADD_GRADING_CANDIDATE,
    "GradingEvent",
    parsed.data.eventId,
    { studentId: parsed.data.studentId },
  );
  return {
    ok: true,
    message: translate("added", { event: result.eventName }),
  };
}

export async function recordGradingOutcomeAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.BELTS_EDIT);
  const eventId = getField(formData, "eventId");
  const studentId = getField(formData, "studentId");
  const rawOutcome = getField(formData, "outcome");
  const outcome =
    rawOutcome === "PROMOTED" || rawOutcome === "ABSENT"
      ? rawOutcome
      : "PENDING";

  await setGradingOutcome(eventId, studentId, outcome, actor.id);

  if (outcome === "PROMOTED") {
    await logAudit(
      actor.id,
      AUDIT_ACTIONS.RECORD_PROMOTION,
      "GradingEvent",
      eventId,
      { studentId },
    );
  } else {
    await logAudit(
      actor.id,
      AUDIT_ACTIONS.UPDATE_GRADING_EVENT,
      "GradingEvent",
      eventId,
      { studentId, outcome },
    );
  }
  revalidatePath(`/belts`);
}

export async function closeGradingEventAction(formData: FormData) {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const eventId = getField(formData, "eventId");
  const disciplineId = getField(formData, "disciplineId");

  try {
    await closeGradingEvent(eventId);
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      error.message.startsWith("Cannot close a grading event")
    ) {
      redirect(`/belts/${disciplineId}/gradings/${eventId}?closeError=pending`);
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_GRADING_EVENT,
      "GradingEvent",
      eventId,
      { status: "CLOSED" },
    );
  }
  revalidatePath(`/belts`);
}

export async function bulkMarkGradingAbsentAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.BELTS_EDIT);
  const eventId = getField(formData, "eventId");
  const disciplineId = getField(formData, "disciplineId");
  const studentIds = formData
    .getAll("studentIds")
    .map((value) => String(value))
    .filter(Boolean);

  const parsed = bulkAbsentSchema.safeParse({ eventId, studentIds });
  if (!parsed.success) {
    redirect(`/belts/${disciplineId}/gradings/${eventId}?bulkError=none`);
  }

  let count = 0;
  try {
    count = await markGradingStudentsAbsent(
      parsed.data.eventId,
      parsed.data.studentIds,
    );
  } catch (error: unknown) {
    if (error instanceof Error) {
      if (error.message === "Grading event not found.") {
        redirect(
          `/belts/${disciplineId}/gradings/${eventId}?bulkError=missing`,
        );
      }
      if (error.message === "This grading event is closed.") {
        redirect(`/belts/${disciplineId}/gradings/${eventId}?bulkError=closed`);
      }
    }
    throw error;
  }

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.UPDATE_GRADING_EVENT,
    "GradingEvent",
    parsed.data.eventId,
    { outcome: "ABSENT", count, bulk: true },
  );
  revalidatePath("/belts");
  redirect(`/belts/${disciplineId}/gradings/${eventId}?bulkAbsent=${count}`);
}

export async function sendGradingInvitesAction(formData: FormData) {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const eventId = getField(formData, "eventId");
  const disciplineId = getField(formData, "disciplineId");

  let sent = 0;
  try {
    sent = await sendGradingInvites(eventId);
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      error.message === "This grading event is closed."
    ) {
      redirect(`/belts/${disciplineId}/gradings/${eventId}?inviteError=closed`);
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.SEND_GRADING_INVITES,
      "GradingEvent",
      eventId,
      { sent },
    );
  }
  revalidatePath(`/belts`);
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function retryGradingInviteAction(
  _previousState: GradingActionState,
  formData: FormData,
): Promise<GradingActionState> {
  const actor = await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts.gradings.event.invites");
  const parsed = retryGradingInviteSchema.safeParse({
    logId: getField(formData, "logId"),
  });
  if (!parsed.success) return { error: translate("retryInvalid") };

  const log = await getEmailLogById(parsed.data.logId);
  if (!log) return { error: translate("retryUnsupported") };
  if (log.type !== "GRADINGINVITE") {
    return { error: translate("retryUnsupported") };
  }
  if (log.status !== "FAILED") {
    return { error: translate("retryOnlyFailed") };
  }
  if (!log.dedupKey || !log.dedupKey.startsWith("grading-invite:")) {
    return { error: translate("retryUnsupported") };
  }
  const parts = log.dedupKey.split(":");
  const eventId = parts[1] ?? "";
  const studentId = parts[2] ?? "";
  if (!eventId || !studentId) {
    return { error: translate("retryUnsupported") };
  }

  const result = await resendGradingInvite({
    eventId,
    studentId,
    logId: log.id,
    sentById: actor.id,
  });
  await logAudit(
    actor.id,
    AUDIT_ACTIONS.RETRY_EMAIL_SEND,
    "NotificationLog",
    log.id,
    { emailed: result.ok },
  );
  return result.ok
    ? { ok: true, message: translate("retried") }
    : { error: translate("retryFailed") };
}
