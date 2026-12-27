"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  createHousehold,
  deleteHousehold,
  updateHousehold,
} from "@/lib/db/households";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getField } from "@/lib/utils";
import {
  householdSchema,
  type HouseholdInputData,
} from "@/lib/schemas/household";

export type HouseholdActionState =
  { error: string } | { ok: true; message: string } | undefined;

function parseHousehold(formData: FormData): HouseholdInputData | null {
  const parsed = householdSchema.safeParse({
    name: getField(formData, "name"),
    contactName: getField(formData, "contactName"),
    contactEmail: getField(formData, "contactEmail"),
    contactPhone: getField(formData, "contactPhone"),
    notes: getField(formData, "notes"),
  });
  return parsed.success ? parsed.data : null;
}

export async function createHouseholdAction(
  _previousState: HouseholdActionState,
  formData: FormData,
): Promise<HouseholdActionState> {
  const actor = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const translate = await getTranslations("Students.households");
  const input = parseHousehold(formData);
  if (!input) {
    return { error: translate("errorInvalid") };
  }

  const id = await createHousehold(input);
  await logAudit(actor.id, AUDIT_ACTIONS.UPDATE_STUDENT, "Household", id, {
    created: input.name,
    hasNotes: input.notes !== null,
  });
  return { ok: true, message: translate("created") };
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

  await updateHousehold(householdId, input);
  await logAudit(
    actor.id,
    AUDIT_ACTIONS.UPDATE_STUDENT,
    "Household",
    householdId,
    { updated: input.name, notesChanged: input.notes !== null },
  );
  // State-fed action — must not revalidatePath (see AGENTS.md).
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
