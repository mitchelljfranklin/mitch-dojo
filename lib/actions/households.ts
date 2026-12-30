"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import { requireAnyPermission, requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  createHouseholdWithMembers,
  deleteHousehold,
  getHouseholdById,
  updateHouseholdWithMembers,
} from "@/lib/db/households";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getField } from "@/lib/utils";
import { isPrismaNotFoundError } from "@/lib/prisma-errors";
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

function parseHousehold(
  formData: FormData,
):
  | { data: HouseholdInputData; fieldErrors?: undefined }
  | { data?: undefined; fieldErrors: Record<string, string> } {
  const parsed = householdSchema.safeParse({
    name: getField(formData, "name"),
    contactName: getField(formData, "contactName"),
    contactEmail: getField(formData, "contactEmail"),
    contactPhone: getField(formData, "contactPhone"),
    notes: getField(formData, "notes"),
    studentIds: formData.getAll("studentIds").map(String).filter(Boolean),
  });
  if (parsed.success) return { data: parsed.data };
  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0] ?? "");
    if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
  }
  return { fieldErrors };
}

function mapHouseholdFieldErrors(
  fieldErrors: Record<string, string>,
  translate: (key: "errorName" | "errorContactEmail") => string,
): Record<string, string> {
  const mapped: Record<string, string> = {};
  for (const [field, message] of Object.entries(fieldErrors)) {
    if (field === "name") mapped[field] = translate("errorName");
    else if (field === "contactEmail")
      mapped[field] = translate("errorContactEmail");
    else mapped[field] = message;
  }
  return mapped;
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
  const parsed = parseHousehold(formData);
  if (!parsed.data) {
    const fieldErrors = mapHouseholdFieldErrors(parsed.fieldErrors, translate);
    return { error: translate("errorInvalid"), fieldErrors };
  }
  const input = parsed.data;

  const canEdit = hasPermission(actor.permissions, PERMISSIONS.STUDENTS_EDIT);
  const syncRoster =
    canEdit && getField(formData, "studentRosterSubmitted") === "1";
  const studentIds = syncRoster ? input.studentIds : [];
  let created: {
    id: string;
    memberSummary: Awaited<
      ReturnType<typeof createHouseholdWithMembers>
    >["memberSummary"];
  };
  try {
    created = await createHouseholdWithMembers(householdInput(input), {
      studentIds,
      syncRoster,
    });
  } catch {
    return {
      error: translate("errorStudents"),
      fieldErrors: { studentIds: translate("errorStudents") },
    };
  }
  const { id, memberSummary } = created;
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
  const parsed = parseHousehold(formData);
  if (!parsed.data) {
    const fieldErrors = mapHouseholdFieldErrors(parsed.fieldErrors, translate);
    return { error: translate("errorInvalid"), fieldErrors };
  }
  const input = parsed.data;
  const previous = await getHouseholdById(householdId);
  if (!previous) {
    return { error: translate("errorNotFound") };
  }

  const syncRoster = getField(formData, "studentRosterSubmitted") === "1";
  let memberSummary: Awaited<
    ReturnType<typeof updateHouseholdWithMembers>
  >["memberSummary"];
  try {
    const updated = await updateHouseholdWithMembers(
      householdId,
      householdInput(input),
      {
        studentIds: syncRoster ? input.studentIds : [],
        syncRoster,
      },
    );
    memberSummary = updated.memberSummary;
  } catch {
    return {
      error: translate("errorStudents"),
      fieldErrors: { studentIds: translate("errorStudents") },
    };
  }
  const notesChanged = previous.notes !== input.notes;
  await logAudit(
    actor.id,
    AUDIT_ACTIONS.UPDATE_STUDENT,
    "Household",
    householdId,
    {
      updated: input.name,
      notesChanged,
      ...(notesChanged ? { hasNotes: input.notes !== null } : {}),
      ...(memberSummary ? { members: memberSummary } : {}),
    },
  );
  // State-fed action - must not revalidatePath (see AGENTS.md).
  return { ok: true, message: translate("updated") };
}

export async function deleteHouseholdAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const householdId = getField(formData, "householdId");
  const household = await getHouseholdById(householdId);
  if (!household) return;

  try {
    await deleteHousehold(householdId);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) return;
    throw error;
  }
  await logAudit(
    actor.id,
    AUDIT_ACTIONS.UPDATE_STUDENT,
    "Household",
    householdId,
    {
      deleted: true,
      name: household.name,
    },
  );
  revalidatePath("/students/households");
}
