"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import { requireAnyPermission, requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  createHousehold,
  deleteHousehold,
  getHouseholdById,
  syncHouseholdMembers,
  updateHousehold,
} from "@/lib/db/households";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getField } from "@/lib/utils";
import {
  householdSchema,
  type HouseholdInputData,
} from "@/lib/schemas/household";

export type HouseholdActionState =
  | { error: string; fieldErrors?: Record<string, string> }
  | {
      ok: true;
      message: string;
      household?: { id: string; name: string };
    }
  | undefined;

function parseHousehold(formData: FormData): HouseholdInputData | null {
  const parsed = householdSchema.safeParse({
    name: getField(formData, "name"),
    contactName: getField(formData, "contactName"),
    contactEmail: getField(formData, "contactEmail"),
    contactPhone: getField(formData, "contactPhone"),
    notes: getField(formData, "notes"),
    studentIds: formData.getAll("studentIds").map(String).filter(Boolean),
  });
  return parsed.success ? parsed.data : null;
}

function householdInput(input: HouseholdInputData) {
  return {
    name: input.name,
    contactName: input.contactName,
    contactEmail: input.contactEmail,
    contactPhone: input.contactPhone,
    notes: input.notes,
  };
}

export async function createHouseholdAction(
  _previousState: HouseholdActionState,
  formData: FormData,
): Promise<HouseholdActionState> {
  const actor = await requireAnyPermission([
    PERMISSIONS.STUDENTS_EDIT,
    PERMISSIONS.STUDENTS_CREATE,
  ]);
  const translate = await getTranslations("Students.households");
  const input = parseHousehold(formData);
  if (!input) {
    return { error: translate("errorInvalid") };
  }

  const id = await createHousehold(householdInput(input));
  let memberSummary: {
    assigned: number;
    unassigned: number;
    memberCount: number;
  } | null = null;
  if (getField(formData, "studentRosterSubmitted") === "1") {
    try {
      memberSummary = await syncHouseholdMembers(id, input.studentIds);
    } catch {
      return {
        error: translate("errorStudents"),
        fieldErrors: { studentIds: translate("errorStudents") },
      };
    }
  }
  await logAudit(actor.id, AUDIT_ACTIONS.UPDATE_STUDENT, "Household", id, {
    created: input.name,
    hasNotes: input.notes !== null,
    ...(memberSummary ? { members: memberSummary } : {}),
  });
  return {
    ok: true,
    message: translate("created"),
    household: { id, name: input.name },
  };
}

export async function updateHouseholdAction(
  _previousState: HouseholdActionState,
  formData: FormData,
): Promise<HouseholdActionState> {
  const actor = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const translate = await getTranslations("Students.households");
  const householdId = getField(formData, "householdId");
  if (!householdId) {
    return { error: translate("errorNotFound") };
  }
  const input = parseHousehold(formData);
  if (!input) {
    return { error: translate("errorInvalid") };
  }
  const previous = await getHouseholdById(householdId);
  if (!previous) {
    return { error: translate("errorNotFound") };
  }

  let memberSummary: {
    assigned: number;
    unassigned: number;
    memberCount: number;
  } | null = null;
  if (getField(formData, "studentRosterSubmitted") === "1") {
    try {
      memberSummary = await syncHouseholdMembers(householdId, input.studentIds);
    } catch {
      return {
        error: translate("errorStudents"),
        fieldErrors: { studentIds: translate("errorStudents") },
      };
    }
  }
  await updateHousehold(householdId, householdInput(input));
  const notesChanged = previous.notes !== input.notes;
  await logAudit(
    actor.id,
    AUDIT_ACTIONS.UPDATE_STUDENT,
    "Household",
    householdId,
    {
      updated: input.name,
      notesChanged,
      ...(notesChanged
        ? { previousNotes: previous.notes, hasNotes: input.notes !== null }
        : {}),
      ...(memberSummary ? { members: memberSummary } : {}),
    },
  );
  // State-fed action - must not revalidatePath (see AGENTS.md).
  return { ok: true, message: translate("updated") };
}

export async function deleteHouseholdAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const householdId = getField(formData, "householdId");

  await deleteHousehold(householdId);
  await logAudit(
    actor.id,
    AUDIT_ACTIONS.UPDATE_STUDENT,
    "Household",
    householdId,
    {
      deleted: true,
    },
  );
  revalidatePath("/students/households");
}
