"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { requirePermission, getCurrentUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  checkPromotionEligibility,
  createBeltRangeEntry,
  createDiscipline,
  deleteBeltRangeEntry,
  deleteDiscipline,
  deletePromotion,
  getDisciplineWithBelts,
  recordHistoricalPromotion,
  recordPromotion,
  updateBeltRangeEntry,
} from "@/lib/db/belts";
import { findStudentForImport } from "@/lib/db/students";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getField } from "@/lib/utils";
import {
  calendarDateUtcStart,
  todayCalendarDateUtc,
} from "@/lib/calendar-date";
import { prisma } from "@/lib/prisma";
import { parseCsvWithHeaders } from "@/lib/csv-parser";
import { beltHistoryImportIssueKey } from "@/lib/imports/csv-errors";
import {
  beltHistoryCsvRowSchema,
  beltLevelSchema,
  promotionSchema,
} from "@/lib/schemas/belt";

export type BeltActionState =
  { error: string } | { ok: true; message: string } | undefined;

// --------------- disciplines ---------------

function isUniqueNameError(error: unknown): boolean {
  return error instanceof Error && error.message.includes("Unique constraint");
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function createDisciplineAction(
  previousState: BeltActionState,
  formData: FormData,
): Promise<BeltActionState> {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts");

  const name = getField(formData, "name")?.trim();
  if (!name || name.length === 0 || name.length > 80) {
    return { error: translate("errors.disciplineName") };
  }

  try {
    await createDiscipline(name);
  } catch (error: unknown) {
    if (isUniqueNameError(error)) {
      return { error: translate("errors.disciplineDuplicate") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.CREATE_DISCIPLINE,
      "Discipline",
      name,
    );
  }
  return { ok: true, message: translate("created") };
}

export async function deleteDisciplineAction(formData: FormData) {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts");
  const disciplineId = getField(formData, "disciplineId");

  try {
    await deleteDiscipline(disciplineId);
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      error.message.startsWith("This discipline has courses")
    ) {
      redirect(
        `/belts?disciplineError=${encodeURIComponent(
          translate("errors.disciplineHasCourses"),
        )}`,
      );
    }
    if (
      error instanceof Error &&
      error.message.startsWith("This discipline is used by learning pages")
    ) {
      redirect(
        `/belts?disciplineError=${encodeURIComponent(
          translate("errors.disciplineHasLearningRules"),
        )}`,
      );
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.DELETE_DISCIPLINE,
      "Discipline",
      disciplineId,
    );
  }
  revalidatePath("/belts");
}

// --------------- discipline belt ladder ---------------

function parseBeltInput(formData: FormData) {
  return beltLevelSchema.safeParse({
    name: getField(formData, "name"),
    colorHex: getField(formData, "colorHex"),
    order: getField(formData, "order"),
    requiredTrainings: getField(formData, "requiredTrainings") || "0",
  });
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function createBeltLevelAction(
  previousState: BeltActionState,
  formData: FormData,
): Promise<BeltActionState> {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts");
  const disciplineId = getField(formData, "disciplineId");

  const parsed = parseBeltInput(formData);
  if (!parsed.success) {
    return { error: translate("errors.beltInvalid") };
  }

  try {
    await createBeltRangeEntry(disciplineId, parsed.data);
  } catch (error: unknown) {
    if (isUniqueNameError(error)) {
      return { error: translate("errors.beltDuplicate") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.CREATE_BELT_LEVEL,
      "BeltRangeEntry",
      parsed.data.name,
      { disciplineId },
    );
  }
  return { ok: true, message: translate("beltAdded") };
}

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function updateBeltLevelAction(
  previousState: BeltActionState,
  formData: FormData,
): Promise<BeltActionState> {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts");
  const beltLevelId = getField(formData, "beltLevelId");

  const parsed = parseBeltInput(formData);
  if (!parsed.success) {
    return { error: translate("errors.beltInvalid") };
  }

  try {
    await updateBeltRangeEntry(beltLevelId, parsed.data);
  } catch (error: unknown) {
    if (isUniqueNameError(error)) {
      return { error: translate("errors.beltDuplicate") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_BELT_LEVEL,
      "BeltRangeEntry",
      beltLevelId,
    );
  }
  return { ok: true, message: translate("beltUpdated") };
}

export async function deleteBeltLevelAction(formData: FormData) {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts");
  const beltLevelId = getField(formData, "beltLevelId");
  const disciplineId = getField(formData, "disciplineId");

  try {
    await deleteBeltRangeEntry(beltLevelId);
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      error.message.startsWith("This belt has been awarded")
    ) {
      redirect(
        `/belts/${disciplineId}?beltError=${encodeURIComponent(
          translate("errors.beltAwarded"),
        )}`,
      );
    }
    if (
      error instanceof Error &&
      error.message.startsWith("This belt is used by learning pages")
    ) {
      redirect(
        `/belts/${disciplineId}?beltError=${encodeURIComponent(
          translate("errors.beltHasLearningRules"),
        )}`,
      );
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.DELETE_BELT_LEVEL,
      "BeltRangeEntry",
      beltLevelId,
    );
  }
  revalidatePath(`/belts/${disciplineId}`);
}

// --------------- promotion ---------------

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function recordPromotionAction(
  previousState: BeltActionState,
  formData: FormData,
): Promise<BeltActionState> {
  const user = await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts");
  const studentId = getField(formData, "studentId");

  const parsed = promotionSchema.safeParse({
    beltRangeEntryId: getField(formData, "beltRangeEntryId"),
    awardedAt: getField(formData, "awardedAt"),
    notes: getField(formData, "notes"),
    trainingsCredit: getField(formData, "trainingsCredit") || "0",
    overrideReason: getField(formData, "overrideReason"),
  });
  if (!parsed.success) {
    return { error: translate("errors.promotionInvalid") };
  }

  // Enforce the training requirement unless the instructor explicitly
  // overrides (make-up gradings, exceptional progression, …). On a
  // first-belt promotion the trainings credit entered with it counts
  // towards its own threshold — the instructor is asserting the student
  // already trained that much elsewhere.
  const eligibility = await checkPromotionEligibility(
    studentId,
    parsed.data.beltRangeEntryId,
  );
  if (eligibility === null) {
    return { error: translate("errors.beltMissing") };
  }
  const requiredTrainings = eligibility.requiredTrainings ?? 0;
  const creditTowardsGate =
    eligibility.currentBeltName === null ? parsed.data.trainingsCredit : 0;
  const effectiveTrainings = eligibility.trainingsTotal + creditTowardsGate;
  const overrideRequired = effectiveTrainings < requiredTrainings;
  const overrideConfirmed = getField(formData, "overrideEligibility") === "on";
  if (overrideRequired) {
    if (!overrideConfirmed) {
      return {
        error: translate("errors.eligibility", {
          belt: eligibility.targetBeltName,
          required: requiredTrainings,
          count: effectiveTrainings,
        }),
      };
    }
    if (!parsed.data.overrideReason) {
      return { error: translate("errors.overrideReasonRequired") };
    }
  }

  try {
    await recordPromotion({
      studentId,
      beltRangeEntryId: parsed.data.beltRangeEntryId,
      awardedAt: new Date(parsed.data.awardedAt),
      notes: parsed.data.notes,
      awardedById: user.id,
      trainingsCredit: parsed.data.trainingsCredit,
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes("not found")) {
      return { error: translate("errors.beltMissing") };
    }
    throw error;
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.RECORD_PROMOTION,
    "StudentBelt",
    parsed.data.beltRangeEntryId,
    overrideRequired
      ? {
          studentId,
          override: true,
          overrideReason: parsed.data.overrideReason,
          recordedTrainings: effectiveTrainings,
          requiredTrainings,
        }
      : { studentId },
  );
  return { ok: true, message: translate("promotionRecorded") };
}

export async function deletePromotionAction(formData: FormData) {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const promotionId = getField(formData, "promotionId");

  await deletePromotion(promotionId);

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.DELETE_PROMOTION,
      "StudentBelt",
      promotionId,
    );
  }
  revalidatePath("/students");
  revalidatePath("/belts");
}

// --------------- belt history import ---------------

export type BeltImportState =
  | { ok: true; message: string; created: number; skipped: number }
  | { ok: false; error: string }
  | undefined;

// Feeds useActionState — must not revalidatePath (see AGENTS.md). Belts must
// already exist in the selected discipline's ladder (per design).
export async function importBeltHistoryAction(
  previousState: BeltImportState,
  formData: FormData,
): Promise<BeltImportState> {
  const actor = await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts.import");
  const disciplineId = getField(formData, "disciplineId");

  const discipline = await prisma.discipline.findUnique({
    where: { id: disciplineId },
    select: { id: true },
  });
  if (!discipline) {
    return { ok: false, error: translate("chooseDiscipline") };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: translate("missingFile") };
  }
  if (file.size > 1_000_000) {
    return { ok: false, error: translate("tooLarge") };
  }

  const text = await file.text();
  const rows = parseCsvWithHeaders(text);
  if (rows.length === 0) {
    return {
      ok: false,
      error: translate("noRows"),
    };
  }

  const belts = await prisma.beltRangeEntry.findMany({
    where: { disciplineId },
    select: { id: true, name: true },
  });
  const beltByName = new Map(
    belts.map((belt) => [belt.name.toLowerCase(), belt]),
  );

  const today = todayCalendarDateUtc();

  const rowErrors: string[] = [];
  const validRows: {
    studentId: string;
    beltRangeEntryId: string;
    awardedAt: Date;
    notes: string | null;
  }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const parsed = beltHistoryCsvRowSchema.safeParse({
      email: raw.email ?? raw.studentemail ?? "",
      firstName: raw.firstname ?? raw.firstName ?? "",
      lastName: raw.lastname ?? raw.lastName ?? "",
      belt: raw.belt ?? "",
      awardedAt: raw.awardedat ?? raw.awardedAt ?? "",
      notes: raw.notes ?? "",
    });
    if (!parsed.success) {
      const message = translate(
        beltHistoryImportIssueKey(parsed.error.issues[0]),
      );
      rowErrors.push(translate("row", { row: i + 2, message }));
      continue;
    }

    const row = parsed.data;
    const belt = beltByName.get(row.belt.toLowerCase());
    if (!belt) {
      rowErrors.push(translate("unknownBelt", { row: i + 2, belt: row.belt }));
      continue;
    }

    const awardedAt = calendarDateUtcStart(row.awardedAt);
    if (awardedAt > today) {
      rowErrors.push(translate("future", { row: i + 2, date: row.awardedAt }));
      continue;
    }

    const match = await findStudentForImport({
      email: row.email,
      firstName: row.firstName,
      lastName: row.lastName,
    });
    if (match.status !== "found") {
      const errorKey =
        match.status === "not_found"
          ? "studentNotFound"
          : match.status === "ambiguous"
            ? "studentAmbiguous"
            : "studentLocation";
      rowErrors.push(translate(errorKey, { row: i + 2 }));
      continue;
    }

    validRows.push({
      studentId: match.studentId,
      beltRangeEntryId: belt.id,
      awardedAt,
      notes: row.notes.length > 0 ? row.notes : null,
    });
  }

  let created = 0;
  let skipped = 0;
  for (const row of validRows) {
    const result = await recordHistoricalPromotion(row);
    if (result === "created") created++;
    else skipped++;
  }

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.IMPORT_BELT_HISTORY,
    "Discipline",
    disciplineId,
    { created, skipped },
  );

  if (created > 0 || skipped > 0) {
    return {
      ok: true,
      message: translate("imported", { created, skipped }),
      created,
      skipped,
    };
  }
  return {
    ok: false,
    error: translate("none", { error: rowErrors[0] ?? "unknown" }),
  };
}
