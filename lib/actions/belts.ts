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
  buildImportPreview,
  buildImportSummary,
  type ImportCommitState,
  type ImportPreviewRow,
  type ImportPreviewState,
} from "@/lib/imports/review";
import {
  beltHistoryCsvRowSchema,
  beltLevelSchema,
  promotionSchema,
} from "@/lib/schemas/belt";
import { PROMOTION_TARGET_NOT_HIGHER_MESSAGE } from "@/lib/belts-errors";
import {
  isPrismaForeignKeyError,
  isPrismaNotFoundError,
} from "@/lib/prisma-errors";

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

  let discipline: Awaited<ReturnType<typeof createDiscipline>>;
  try {
    discipline = await createDiscipline(name);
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
      discipline.id,
      { name: discipline.name ?? name },
    );
  }
  return { ok: true, message: translate("created") };
}

export async function deleteDisciplineAction(formData: FormData) {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts");
  const disciplineId = getField(formData, "disciplineId");
  const discipline = await prisma.discipline.findUnique({
    where: { id: disciplineId },
    select: { name: true },
  });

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
    if (
      error instanceof Error &&
      error.message.startsWith("This discipline has student progression")
    ) {
      redirect(
        `/belts?disciplineError=${encodeURIComponent(
          translate("errors.disciplineHasProgression"),
        )}`,
      );
    }
    if (
      error instanceof Error &&
      error.message.startsWith("This discipline has grading history")
    ) {
      redirect(
        `/belts?disciplineError=${encodeURIComponent(
          translate("errors.disciplineHasGrading"),
        )}`,
      );
    }
    if (isPrismaNotFoundError(error)) {
      revalidatePath("/belts");
      return;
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
      discipline?.name ? { name: discipline.name } : undefined,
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

  let beltLevel: Awaited<ReturnType<typeof createBeltRangeEntry>>;
  try {
    beltLevel = await createBeltRangeEntry(disciplineId, parsed.data);
  } catch (error: unknown) {
    if (isUniqueNameError(error)) {
      return { error: translate("errors.beltDuplicate") };
    }
    if (isPrismaForeignKeyError(error)) {
      return { error: translate("errors.beltInvalid") };
    }
    throw error;
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.CREATE_BELT_LEVEL,
      "BeltRangeEntry",
      beltLevel.id,
      { disciplineId, name: beltLevel.name ?? parsed.data.name },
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

  const existingBelt = await prisma.beltRangeEntry.findUnique({
    where: { id: beltLevelId },
    select: { name: true, disciplineId: true },
  });

  try {
    await updateBeltRangeEntry(beltLevelId, parsed.data);
  } catch (error: unknown) {
    if (isUniqueNameError(error)) {
      return { error: translate("errors.beltDuplicate") };
    }
    if (isPrismaNotFoundError(error)) {
      return { error: translate("errors.beltMissing") };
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
      {
        name: parsed.data.name,
        ...(existingBelt?.disciplineId
          ? { disciplineId: existingBelt.disciplineId }
          : {}),
        ...(existingBelt?.name && existingBelt.name !== parsed.data.name
          ? { previousName: existingBelt.name }
          : {}),
      },
    );
  }
  return { ok: true, message: translate("beltUpdated") };
}

export async function deleteBeltLevelAction(formData: FormData) {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts");
  const beltLevelId = getField(formData, "beltLevelId");
  const disciplineId = getField(formData, "disciplineId");
  const existingBelt = await prisma.beltRangeEntry.findUnique({
    where: { id: beltLevelId },
    select: { name: true, disciplineId: true },
  });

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
    if (isPrismaNotFoundError(error)) {
      redirect(
        `/belts/${disciplineId}?beltError=${encodeURIComponent(
          translate("errors.beltMissing"),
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
      existingBelt
        ? {
            name: existingBelt.name,
            disciplineId: existingBelt.disciplineId,
          }
        : undefined,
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
  if (eligibility.status === "not_higher") {
    return { error: translate("errors.notHigherBelt") };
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

  let promotionId: string;
  try {
    promotionId = await recordPromotion({
      studentId,
      beltRangeEntryId: parsed.data.beltRangeEntryId,
      awardedAt: new Date(parsed.data.awardedAt),
      notes: parsed.data.notes,
      awardedById: user.id,
      // The prior-trainings credit is a one-time first-belt assertion; a
      // later promotion must never carry another credit into the counter.
      trainingsCredit: creditTowardsGate,
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes("not found")) {
      return { error: translate("errors.beltMissing") };
    }
    if (
      error instanceof Error &&
      error.message === PROMOTION_TARGET_NOT_HIGHER_MESSAGE
    ) {
      return { error: translate("errors.notHigherBelt") };
    }
    throw error;
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.RECORD_PROMOTION,
    "StudentBelt",
    promotionId,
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

  try {
    await deletePromotion(promotionId);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) return;
    throw error;
  }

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

// --------------- belt history import (preview -> confirm) ---------------

type BeltParsedRow = {
  rowNumber: number;
  label: string;
  studentId: string;
  beltRangeEntryId: string;
  awardedAt: Date;
  notes: string | null;
};

async function analyzeBeltImportCsv(
  disciplineId: string,
  text: string,
  translate: (key: string, values?: Record<string, string | number>) => string,
  translateCommon: (key: string) => string,
) {
  const discipline = await prisma.discipline.findUnique({
    where: { id: disciplineId },
    select: { id: true },
  });
  if (!discipline) {
    return { error: "chooseDiscipline" as const, preview: null, validRows: [] };
  }
  const rows = parseCsvWithHeaders(text);
  if (rows.length === 0) {
    return { empty: true as const, preview: null, validRows: [] };
  }
  const belts = await prisma.beltRangeEntry.findMany({
    where: { disciplineId },
    select: { id: true, name: true },
  });
  const beltByName = new Map(
    belts.map((belt) => [belt.name.toLowerCase(), belt]),
  );
  const today = todayCalendarDateUtc();
  const previewRows: ImportPreviewRow[] = [];
  const candidates: BeltParsedRow[] = [];

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const rowNumber = i + 2;
    const parsed = beltHistoryCsvRowSchema.safeParse({
      email: raw.email ?? raw.studentemail ?? "",
      firstName: raw.firstname ?? raw.firstName ?? "",
      lastName: raw.lastname ?? raw.lastName ?? "",
      belt: raw.belt ?? "",
      awardedAt: raw.awardedat ?? raw.awardedAt ?? "",
      notes: raw.notes ?? "",
    });
    const rawName = [
      raw.firstname ?? raw.firstName,
      raw.lastname ?? raw.lastName,
    ]
      .filter(Boolean)
      .join(" ");
    const label = [
      rawName || raw.email || raw.studentemail || "",
      raw.belt ?? "",
      raw.awardedat ?? raw.awardedAt ?? "",
    ]
      .filter(Boolean)
      .join(" · ");
    if (!parsed.success) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [
          translate("row", {
            row: rowNumber,
            message: translate(
              beltHistoryImportIssueKey(parsed.error.issues[0]),
            ),
          }),
        ],
      });
      continue;
    }

    const row = parsed.data;
    const belt = beltByName.get(row.belt.toLowerCase());
    if (!belt) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [
          translate("unknownBelt", { row: rowNumber, belt: row.belt }),
        ],
      });
      continue;
    }

    const awardedAt = calendarDateUtcStart(row.awardedAt);
    if (awardedAt > today) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [
          translate("future", { row: rowNumber, date: row.awardedAt }),
        ],
      });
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
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [translate(errorKey, { row: rowNumber })],
      });
      continue;
    }

    candidates.push({
      rowNumber,
      label,
      studentId: match.studentId,
      beltRangeEntryId: belt.id,
      awardedAt,
      notes: row.notes.length > 0 ? row.notes : null,
    });
  }

  const existingBelts =
    candidates.length > 0
      ? await prisma.studentBelt.findMany({
          where: {
            studentId: {
              in: [...new Set(candidates.map((row) => row.studentId))],
            },
            beltRangeEntryId: {
              in: [...new Set(candidates.map((row) => row.beltRangeEntryId))],
            },
          },
          select: {
            studentId: true,
            beltRangeEntryId: true,
            awardedAt: true,
          },
        })
      : [];
  const existingKeys = new Set(
    existingBelts.map(
      (row) =>
        `${row.studentId}|${row.beltRangeEntryId}|${row.awardedAt.toISOString().slice(0, 10)}`,
    ),
  );
  const seenKeys = new Set<string>();
  const validRows: BeltParsedRow[] = [];
  for (const row of candidates) {
    const key = `${row.studentId}|${row.beltRangeEntryId}|${row.awardedAt.toISOString().slice(0, 10)}`;
    if (existingKeys.has(key) || seenKeys.has(key)) {
      previewRows.push({
        rowNumber: row.rowNumber,
        label: row.label,
        status: "duplicate",
        messages: [translateCommon("duplicateMessage")],
      });
      continue;
    }
    seenKeys.add(key);
    previewRows.push({
      rowNumber: row.rowNumber,
      label: row.label,
      status: "valid",
      messages: [],
    });
    validRows.push(row);
  }
  previewRows.sort((a, b) => a.rowNumber - b.rowNumber);
  return {
    empty: false as const,
    preview: buildImportPreview(previewRows),
    validRows,
  };
}

async function readBeltImportFile(formData: FormData) {
  const disciplineId = getField(formData, "disciplineId");
  const file = formData.get("file");
  return { disciplineId, file };
}

export async function previewBeltHistoryImportAction(
  _previousState: ImportPreviewState,
  formData: FormData,
): Promise<ImportPreviewState> {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts.import");
  const translateCommon = await getTranslations("Common.import");
  const { disciplineId, file } = await readBeltImportFile(formData);
  if (!disciplineId) {
    return { ok: false, error: translate("chooseDiscipline") };
  }
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: translate("missingFile") };
  }
  if (file.size > 1_000_000) {
    return { ok: false, error: translate("tooLarge") };
  }
  const analysis = await analyzeBeltImportCsv(
    disciplineId,
    await file.text(),
    translate,
    translateCommon,
  );
  if ("error" in analysis) {
    return { ok: false, error: translate("chooseDiscipline") };
  }
  if (analysis.empty || !analysis.preview) {
    return { ok: false, error: translate("noRows") };
  }
  return { ok: true, preview: analysis.preview };
}

export async function commitBeltHistoryImportAction(
  _previousState: ImportCommitState,
  formData: FormData,
): Promise<ImportCommitState> {
  const actor = await requirePermission(PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts.import");
  const translateCommon = await getTranslations("Common.import");
  const { disciplineId, file } = await readBeltImportFile(formData);
  if (!disciplineId) {
    return { ok: false, error: translate("chooseDiscipline") };
  }
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: translate("missingFile") };
  }
  if (file.size > 1_000_000) {
    return { ok: false, error: translate("tooLarge") };
  }
  const analysis = await analyzeBeltImportCsv(
    disciplineId,
    await file.text(),
    translate,
    translateCommon,
  );
  if ("error" in analysis) {
    return { ok: false, error: translate("chooseDiscipline") };
  }
  if (analysis.empty || !analysis.preview) {
    return { ok: false, error: translate("noRows") };
  }
  if (analysis.validRows.length === 0) {
    return {
      ok: false,
      error: translate("none", {
        error: analysis.preview.errorMessages[0] ?? "",
      }),
    };
  }

  let created = 0;
  let skipped = 0;
  const rowsToImport = [...analysis.validRows].sort(
    (left, right) =>
      left.studentId.localeCompare(right.studentId) ||
      left.beltRangeEntryId.localeCompare(right.beltRangeEntryId) ||
      left.awardedAt.getTime() - right.awardedAt.getTime(),
  );
  try {
    await prisma.$transaction(
      async (tx) => {
        for (const row of rowsToImport) {
          const result = await recordHistoricalPromotion(row, tx);
          if (result === "created") created++;
          else skipped++;
        }
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  } catch {
    return {
      ok: false,
      error: translate("none", { error: translate("invalidValue") }),
    };
  }
  const summary = buildImportSummary({
    created,
    duplicates: analysis.preview.duplicates + skipped,
    failed: analysis.preview.errors,
    errors: analysis.preview.errorMessages,
  });

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.IMPORT_BELT_HISTORY,
    "Discipline",
    disciplineId,
    { created, skipped: summary.skipped, failed: summary.failed },
  );

  if (created === 0 && summary.duplicates === 0) {
    return {
      ok: false,
      error: translate("none", { error: summary.errors[0] ?? "" }),
    };
  }
  return {
    ok: true,
    message: translate("imported", {
      created,
      skipped: summary.duplicates,
    }),
    summary,
  };
}
