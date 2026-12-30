"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { requirePermission, getCurrentUser } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  bulkAssignDisciplines,
  createStudent,
  deleteStudent,
  getStudentBeltHistoryDisciplineIds,
  setStudentPhoto,
  updateStudent,
  updateStudentStatus,
  updateStudentsStatus,
} from "@/lib/db/students";
import { listLocations } from "@/lib/db/locations";
import { enrollStudent, startOfToday } from "@/lib/db/memberships";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { resolveCountryCode } from "@/lib/countries";
import { FILE_NAME_MAX_LENGTH } from "@/lib/schemas/limits";
import { getField } from "@/lib/utils";
import { prisma } from "@/lib/prisma";
import { storage } from "@/lib/storage";
import {
  getUploadLimits,
  isAllowedUploadExtension,
  isDangerousUploadMime,
  validateMagicBytes,
} from "@/lib/upload-validation";
import { parseCsvWithHeaders } from "@/lib/csv-parser";
import {
  isPrismaForeignKeyError,
  isPrismaNotFoundError,
} from "@/lib/prisma-errors";
import { studentImportIssueKey } from "@/lib/imports/csv-errors";
import {
  buildImportPreview,
  buildImportSummary,
  type ImportCommitState,
  type ImportPreviewRow,
  type ImportPreviewState,
} from "@/lib/imports/review";
import {
  studentSchema,
  studentImportSchema,
  studentCsvRowSchema,
  STUDENT_STATUSES,
  applyMedicalPermission,
  findRemovedDisciplinesWithHistory,
  type StudentInput,
  type StudentCsvRow,
} from "@/lib/schemas/student";
import {
  Prisma,
  type StudentStatus,
} from "../../prisma/generated/prisma/client";

export type StudentFormState =
  | { error: string; fieldErrors?: Record<string, string> }
  | { ok: true; message: string }
  | undefined;

type TranslateError = (key: string) => string;

// Zod stops at the first issue for these single-field rules; map its path to a
// specific translated message so the form can say what is actually missing.
function studentIssueMessage(
  issue: { path: readonly PropertyKey[]; message: string; code?: string },
  translate: TranslateError,
): string {
  return translate(studentImportIssueKey(issue));
}

function studentValidationError(
  issues: { path: readonly PropertyKey[]; message: string }[],
  translate: TranslateError,
): { error: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (typeof field !== "string" || field in fieldErrors) continue;
    fieldErrors[field] = studentIssueMessage(issue, translate);
  }
  const first = issues[0];
  return {
    error: first ? studentIssueMessage(first, translate) : translate("invalid"),
    fieldErrors,
  };
}

function parseStudentInput(formData: FormData) {
  return studentSchema.safeParse({
    firstName: getField(formData, "firstName"),
    lastName: getField(formData, "lastName"),
    email: getField(formData, "email"),
    phone: getField(formData, "phone"),
    dateOfBirth: getField(formData, "dateOfBirth"),
    emergencyContactName: getField(formData, "emergencyContactName"),
    emergencyContactPhone: getField(formData, "emergencyContactPhone"),
    guardianName: getField(formData, "guardianName"),
    guardianEmail: getField(formData, "guardianEmail"),
    guardianPhone: getField(formData, "guardianPhone"),
    guardianRelationship: getField(formData, "guardianRelationship"),
    householdId: getField(formData, "householdId") || undefined,
    medicalMedications: getField(formData, "medicalMedications"),
    medicalConditions: getField(formData, "medicalConditions"),
    medicalInjuries: getField(formData, "medicalInjuries"),
    addressLine: getField(formData, "addressLine"),
    city: getField(formData, "city"),
    state: getField(formData, "state"),
    postcode: getField(formData, "postcode"),
    country: getField(formData, "country"),
    status: getField(formData, "status") || "TRIAL",
    notes: getField(formData, "notes"),
    locationIds: formData
      .getAll("locationIds")
      .map((value) => String(value))
      .filter(Boolean),
    primaryLocationId: getField(formData, "primaryLocationId"),
    disciplineIds: formData
      .getAll("disciplineIds")
      .map((value) => String(value))
      .filter(Boolean),
  });
}

function isDuplicateEmailError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

// Fills blank guardian contact from the household the student joins, so a
// sibling inherits the family contact.
async function inheritHouseholdContact(
  data: StudentInput,
): Promise<StudentInput> {
  if (!data.householdId) return data;
  const household = await prisma.household.findUnique({
    where: { id: data.householdId },
    select: { contactName: true, contactEmail: true, contactPhone: true },
  });
  if (!household) return data;
  return {
    ...data,
    guardianName: data.guardianName ?? household.contactName,
    guardianEmail: data.guardianEmail ?? household.contactEmail,
    guardianPhone: data.guardianPhone ?? household.contactPhone,
  };
}

async function handlePhotoUpload(
  formData: FormData,
  currentPhotoKey: string | null,
): Promise<{ photoKey: string | null; error?: string }> {
  const translate = await getTranslations("Students.errors");
  const removePhoto = getField(formData, "removePhoto") === "true";
  const photoFile = formData.get("photoFile");

  if (removePhoto) {
    return { photoKey: null };
  }
  if (!(photoFile instanceof File) || photoFile.size === 0) {
    return { photoKey: currentPhotoKey };
  }

  if (photoFile.size > 2 * 1024 * 1024) {
    return { photoKey: currentPhotoKey, error: translate("photoTooLarge") };
  }
  if (
    !photoFile.type.startsWith("image/") ||
    isDangerousUploadMime(photoFile.type)
  ) {
    return { photoKey: currentPhotoKey, error: translate("photoType") };
  }
  const ext = photoFile.name.split(".").pop()?.toLowerCase() ?? "";
  if (!["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) {
    return {
      photoKey: currentPhotoKey,
      error: translate("photoFormat"),
    };
  }
  const buffer = Buffer.from(await photoFile.arrayBuffer());
  if (!validateMagicBytes(ext, buffer)) {
    return {
      photoKey: currentPhotoKey,
      error: translate("photoMismatch"),
    };
  }

  const fileName = `student-photo-${randomBytes(8).toString("hex")}.${ext}`;
  await storage.save(fileName, buffer);
  return { photoKey: fileName };
}

export async function createStudentAction(
  previousState: StudentFormState,
  formData: FormData,
): Promise<StudentFormState> {
  const actor = await requirePermission(PERMISSIONS.STUDENTS_CREATE);
  const translate = await getTranslations("Students.errors");

  const parsed = parseStudentInput(formData);
  if (!parsed.success) {
    return studentValidationError(parsed.error.issues, translate);
  }

  // Medical PHI is gated by students:medical on the WRITE side too: without
  // it the fields are never rendered, so anything submitted (including a
  // crafted request) must be ignored rather than stored.
  const data = await inheritHouseholdContact(
    applyMedicalPermission(
      parsed.data,
      null,
      hasPermission(actor.permissions, PERMISSIONS.STUDENTS_MEDICAL),
    ),
  );

  const { photoKey, error } = await handlePhotoUpload(formData, null);
  if (error) {
    return { error };
  }

  let studentId: string;
  try {
    studentId = await createStudent(data);
  } catch (createError: unknown) {
    if (photoKey) {
      await storage.delete(photoKey).catch(() => undefined);
    }
    if (isDuplicateEmailError(createError)) {
      return {
        error: translate("duplicateEmail"),
        fieldErrors: { email: translate("duplicateEmail") },
      };
    }
    if (isPrismaForeignKeyError(createError)) {
      return { error: translate("invalidValue") };
    }
    throw createError;
  }

  if (photoKey) {
    await setStudentPhoto(studentId, photoKey);
  }

  await logAudit(actor.id, AUDIT_ACTIONS.CREATE_STUDENT, "Student", studentId);
  redirect(`/students/${studentId}?created=1`);
}

export async function updateStudentAction(
  previousState: StudentFormState,
  formData: FormData,
): Promise<StudentFormState> {
  const actor = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const studentId = getField(formData, "studentId");
  const translate = await getTranslations("Students.errors");

  const parsed = parseStudentInput(formData);
  if (!parsed.success) {
    return studentValidationError(parsed.error.issues, translate);
  }

  const existing = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      photoKey: true,
      medicalMedications: true,
      medicalConditions: true,
      medicalInjuries: true,
      disciplines: { select: { disciplineId: true } },
    },
  });

  if (!existing) {
    return { error: translate("invalidValue") };
  }
  if (existing) {
    const existingDisciplines = existing.disciplines.map(
      (link) => link.disciplineId,
    );
    const removedHistoryDisciplines = findRemovedDisciplinesWithHistory(
      existingDisciplines,
      parsed.data.disciplineIds,
      await getStudentBeltHistoryDisciplineIds(studentId),
    );
    if (
      removedHistoryDisciplines.length > 0 &&
      getField(formData, "confirmDisciplineRemoval") !== "true"
    ) {
      return {
        error: translate("disciplineRemoval"),
        fieldErrors: { disciplineIds: translate("disciplineRemoval") },
      };
    }
  }

  // Without students:medical the medical inputs are absent from the form —
  // writing the parsed (empty → null) values would erase the student's PHI.
  // Preserve the stored values (and ignore any crafted submission) instead.
  const data = await inheritHouseholdContact(
    applyMedicalPermission(
      parsed.data,
      existing,
      hasPermission(actor.permissions, PERMISSIONS.STUDENTS_MEDICAL),
    ),
  );

  const { photoKey, error } = await handlePhotoUpload(
    formData,
    existing?.photoKey ?? null,
  );
  if (error) {
    return { error };
  }

  try {
    await updateStudent(studentId, data);
  } catch (updateError: unknown) {
    if (photoKey && photoKey !== (existing?.photoKey ?? null)) {
      await storage.delete(photoKey).catch(() => undefined);
    }
    if (isDuplicateEmailError(updateError)) {
      return {
        error: translate("duplicateEmail"),
        fieldErrors: { email: translate("duplicateEmail") },
      };
    }
    if (
      isPrismaNotFoundError(updateError) ||
      isPrismaForeignKeyError(updateError)
    ) {
      return { error: translate("invalidValue") };
    }
    throw updateError;
  }

  if (photoKey !== (existing?.photoKey ?? null)) {
    await setStudentPhoto(studentId, photoKey);
  }

  await logAudit(actor.id, AUDIT_ACTIONS.UPDATE_STUDENT, "Student", studentId);
  // Post/redirect/get: land back on the student's display page with a flash
  // toast (redirect() supersedes the useActionState return value).
  redirect(`/students/${studentId}?updated=1`);
}

export async function deleteStudentAction(formData: FormData) {
  await requirePermission(PERMISSIONS.STUDENTS_DELETE);
  const studentId = getField(formData, "studentId");
  let deleted: Awaited<ReturnType<typeof deleteStudent>>;
  try {
    deleted = await deleteStudent(studentId);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      redirect("/students");
    }
    throw error;
  }
  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.DELETE_STUDENT,
      "Student",
      studentId,
      deleted
        ? { label: `${deleted.firstName} ${deleted.lastName}`.trim() }
        : undefined,
    );
  }
  redirect("/students");
}

export async function updateStudentStatusAction(formData: FormData) {
  await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const studentId = getField(formData, "studentId");
  const status = getField(formData, "status");
  if (!STUDENT_STATUSES.includes(status as StudentStatus)) {
    return;
  }
  try {
    await updateStudentStatus(studentId, status as StudentStatus);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) return;
    throw error;
  }
  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_STUDENT_STATUS,
      "Student",
      studentId,
      { status },
    );
  }
  revalidatePath(`/students/${studentId}`);
}

export async function addAttachmentAction(
  previousState: { ok: boolean; message: string } | undefined,
  formData: FormData,
): Promise<{ ok: boolean; message: string } | undefined> {
  await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const translate = await getTranslations("Students.attachments");
  const studentId = getField(formData, "studentId");
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true },
  });
  if (!student) {
    return { ok: false, message: translate("missingStudent") };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: translate("missingFile") };
  }
  const uploadLimits = await getUploadLimits();
  if (file.size > uploadLimits.maxUploadBytes) {
    return {
      ok: false,
      message: translate("tooLarge", {
        mb: Math.round(uploadLimits.maxUploadBytes / (1024 * 1024)),
      }),
    };
  }

  const fileName = file.name;
  const displayName = getField(formData, "displayName") || fileName;
  if (
    fileName.length > FILE_NAME_MAX_LENGTH ||
    displayName.length > FILE_NAME_MAX_LENGTH
  ) {
    return { ok: false, message: translate("nameTooLong") };
  }
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (isDangerousUploadMime(file.type)) {
    return {
      ok: false,
      message: translate("badType", { ext }),
    };
  }
  if (!isAllowedUploadExtension(ext, uploadLimits)) {
    return {
      ok: false,
      message: translate("badType", { ext }),
    };
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!validateMagicBytes(ext, buffer)) {
    return {
      ok: false,
      message: translate("mismatch"),
    };
  }

  const storageKey = `student-attachment-${randomBytes(12).toString("hex")}.${ext}`;
  await storage.save(storageKey, buffer);
  await prisma.attachment.create({
    data: {
      entityType: "Student",
      entityId: studentId,
      fileName,
      storageKey,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      displayName,
    },
  });

  const user = await getCurrentUser();
  if (user) {
    await logAudit(user.id, AUDIT_ACTIONS.UPDATE_STUDENT, "Student", studentId);
  }
  // No revalidatePath: this feeds useActionState — the client refreshes via
  // useActionFeedback (see AGENTS.md).
  return { ok: true, message: translate("added") };
}

export async function deleteAttachmentAction(formData: FormData) {
  await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const attachmentId = getField(formData, "attachmentId");
  const studentId = getField(formData, "studentId");

  const attachment = await prisma.attachment.findFirst({
    where: {
      id: attachmentId,
      entityType: "Student",
      entityId: studentId,
    },
  });
  if (!attachment) return;

  const deleted = await prisma.attachment.deleteMany({
    where: {
      id: attachmentId,
      entityType: "Student",
      entityId: studentId,
    },
  });
  if (deleted.count === 0) return;
  await storage.delete(attachment.storageKey).catch(() => undefined);

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_STUDENT,
      "Student",
      studentId,
      {
        attachmentId,
        removed: attachment.storageKey,
      },
    );
  }

  revalidatePath(`/students/${studentId}`);
}

// --------------- CSV import (preview -> confirm) ---------------

function studentImportIssueMessage(
  issue:
    | { path?: readonly PropertyKey[]; message: string; code?: string }
    | undefined,
  translateErrors: (key: string) => string,
): string {
  return translateErrors(studentImportIssueKey(issue));
}

async function analyzeStudentCsv(
  text: string,
  translate: (key: string, values?: Record<string, string | number>) => string,
  translateErrors: (key: string) => string,
  translateCommon: (key: string) => string,
  locations: { id: string; name: string }[],
) {
  const rows = parseCsvWithHeaders(text);
  if (rows.length === 0) {
    return { empty: true as const, preview: null, validInputs: [] };
  }

  const locationIdByName = new Map(
    locations.map((location) => [location.name.toLowerCase(), location.id]),
  );
  const existingStudents = await prisma.student.findMany({
    select: {
      email: true,
      firstName: true,
      lastName: true,
      locations: { select: { locationId: true } },
    },
  });
  const existingEmails = new Set(
    existingStudents
      .map((student) => student.email?.toLowerCase())
      .filter((email): email is string => Boolean(email)),
  );
  const nameLocationKey = (
    firstName: string,
    lastName: string,
    locationId: string,
  ) =>
    `${firstName.trim().toLowerCase()}|${lastName.trim().toLowerCase()}|${locationId}`;
  const existingNameLocations = new Set<string>();
  for (const student of existingStudents) {
    for (const link of student.locations) {
      existingNameLocations.add(
        nameLocationKey(student.firstName, student.lastName, link.locationId),
      );
    }
  }
  const seenEmails = new Set<string>();
  const seenNameLocations = new Set<string>();
  const previewRows: ImportPreviewRow[] = [];
  const validInputs: { rowNumber: number; input: StudentInput }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const rowNumber = i + 2;
    const rawLocations = (raw.locations ?? "")
      .split(";")
      .map((name) => name.trim())
      .filter(Boolean);

    const parsedRow = studentCsvRowSchema.safeParse({
      firstName: raw.firstname ?? raw.firstName ?? "",
      lastName: raw.lastname ?? raw.lastName ?? "",
      email: raw.email ?? "",
      phone: raw.phone ?? "",
      dateOfBirth: raw.dateofbirth ?? raw.dateOfBirth ?? "",
      emergencyContactName: raw.emergencycontactname ?? "",
      emergencyContactPhone: raw.emergencycontactphone ?? "",
      guardianName: raw.guardianname ?? raw.guardianName ?? "",
      guardianEmail: raw.guardianemail ?? raw.guardianEmail ?? "",
      guardianPhone: raw.guardianphone ?? raw.guardianPhone ?? "",
      guardianRelationship:
        raw.guardianrelationship ?? raw.guardianRelationship ?? "",
      addressLine: raw.addressline ?? raw.addressLine ?? "",
      city: raw.city ?? "",
      state: raw.state ?? "",
      postcode: raw.postcode ?? "",
      country: raw.country ?? "",
      status: raw.status ?? "",
      notes: raw.notes ?? "",
      locations: raw.locations ?? "",
      primaryLocation: raw.primarylocation ?? raw.primaryLocation ?? "",
    });
    const rawName = [
      raw.firstname ?? raw.firstName,
      raw.lastname ?? raw.lastName,
    ]
      .filter(Boolean)
      .join(" ");

    if (!parsedRow.success) {
      previewRows.push({
        rowNumber,
        label: rawName,
        status: "error",
        messages: [
          translate("row", {
            row: rowNumber,
            message: studentImportIssueMessage(
              parsedRow.error.issues[0],
              translateErrors,
            ),
          }),
        ],
      });
      continue;
    }

    const csvRow: StudentCsvRow = parsedRow.data;
    const label = `${csvRow.firstName} ${csvRow.lastName}`.trim() || rawName;
    const unknownLocations = rawLocations.filter(
      (name) => !locationIdByName.has(name.toLowerCase()),
    );
    if (unknownLocations.length > 0) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [
          translate("unknownLocations", {
            row: rowNumber,
            names: unknownLocations.join(", "),
          }),
        ],
      });
      continue;
    }

    const locationIds = rawLocations.map((name) =>
      locationIdByName.get(name.toLowerCase())!,
    );
    const primaryName = csvRow.primaryLocation || rawLocations[0] || "";
    const primaryLocationId = locationIdByName.get(primaryName.toLowerCase());
    if (!primaryLocationId) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [translate("noLocation", { row: rowNumber })],
      });
      continue;
    }

    const input = studentImportSchema.safeParse({
      firstName: csvRow.firstName,
      lastName: csvRow.lastName,
      email: csvRow.email,
      phone: csvRow.phone,
      dateOfBirth: csvRow.dateOfBirth,
      emergencyContactName: csvRow.emergencyContactName,
      emergencyContactPhone: csvRow.emergencyContactPhone,
      guardianName: csvRow.guardianName,
      guardianEmail: csvRow.guardianEmail,
      guardianPhone: csvRow.guardianPhone,
      guardianRelationship: csvRow.guardianRelationship,
      addressLine: csvRow.addressLine,
      city: csvRow.city,
      state: csvRow.state,
      postcode: csvRow.postcode,
      country: resolveCountryCode(csvRow.country) ?? "",
      status: csvRow.status,
      notes: csvRow.notes,
      locationIds,
      primaryLocationId,
      disciplineIds: [],
    });
    if (!input.success) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [
          translate("row", {
            row: rowNumber,
            message: studentImportIssueMessage(
              input.error.issues[0],
              translateErrors,
            ),
          }),
        ],
      });
      continue;
    }

    const email = input.data.email?.toLowerCase() ?? null;
    const rowNameLocationKeys = locationIds.map((locationId) =>
      nameLocationKey(input.data.firstName, input.data.lastName, locationId),
    );
    const duplicateByNameLocation = rowNameLocationKeys.some(
      (key) => existingNameLocations.has(key) || seenNameLocations.has(key),
    );
    const duplicate =
      email !== null
        ? existingEmails.has(email) || seenEmails.has(email)
        : duplicateByNameLocation;
    if (email) seenEmails.add(email);
    for (const key of rowNameLocationKeys) seenNameLocations.add(key);
    if (duplicate) {
      previewRows.push({
        rowNumber,
        label,
        status: "duplicate",
        messages: [translateCommon("duplicateMessage")],
      });
      continue;
    }
    previewRows.push({ rowNumber, label, status: "valid", messages: [] });
    validInputs.push({ rowNumber, input: input.data });
  }

  return {
    empty: false as const,
    preview: buildImportPreview(previewRows),
    validInputs,
  };
}

export async function previewStudentsImportAction(
  _previousState: ImportPreviewState,
  formData: FormData,
): Promise<ImportPreviewState> {
  await requirePermission(PERMISSIONS.STUDENTS_CREATE);
  const translate = await getTranslations("Students.import");
  const translateErrors = await getTranslations("Students.errors");
  const translateCommon = await getTranslations("Common.import");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: translate("missingFile") };
  }
  if (file.size > 1_000_000) {
    return { ok: false, error: translate("tooLarge") };
  }
  const locations = await listLocations();
  const analysis = await analyzeStudentCsv(
    await file.text(),
    translate,
    translateErrors,
    translateCommon,
    locations,
  );
  if (analysis.empty || !analysis.preview) {
    return { ok: false, error: translate("noRows") };
  }
  return { ok: true, preview: analysis.preview };
}

export async function commitStudentsImportAction(
  _previousState: ImportCommitState,
  formData: FormData,
): Promise<ImportCommitState> {
  const actor = await requirePermission(PERMISSIONS.STUDENTS_CREATE);
  const translate = await getTranslations("Students.import");
  const translateErrors = await getTranslations("Students.errors");
  const translateCommon = await getTranslations("Common.import");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: translate("missingFile") };
  }
  if (file.size > 1_000_000) {
    return { ok: false, error: translate("tooLarge") };
  }
  const locations = await listLocations();
  const analysis = await analyzeStudentCsv(
    await file.text(),
    translate,
    translateErrors,
    translateCommon,
    locations,
  );
  if (analysis.empty || !analysis.preview) {
    return { ok: false, error: translate("noRows") };
  }
  if (analysis.validInputs.length === 0) {
    return {
      ok: false,
      error: translate("noValid", {
        error: analysis.preview.errorMessages[0] ?? "",
      }),
    };
  }

  let count = 0;
  let runtimeDuplicates = 0;
  const runtimeErrors: string[] = [];
  for (const row of analysis.validInputs) {
    try {
      await createStudent(row.input);
      count++;
    } catch (error: unknown) {
      if (isDuplicateEmailError(error)) {
        runtimeDuplicates++;
      } else {
        runtimeErrors.push(
          translate("row", {
            row: row.rowNumber,
            message: translateErrors("invalidValue"),
          }),
        );
      }
    }
  }

  const summary = buildImportSummary({
    created: count,
    duplicates: analysis.preview.duplicates + runtimeDuplicates,
    failed: analysis.preview.errors + runtimeErrors.length,
    errors: [...analysis.preview.errorMessages, ...runtimeErrors],
  });

  await logAudit(actor.id, AUDIT_ACTIONS.IMPORT_STUDENT, "Student", undefined, {
    count,
    skipped: summary.skipped,
    failed: summary.failed,
  });

  return {
    ok: true,
    message:
      count > 0
        ? translate("imported", { count })
        : translate("noneImported", { error: summary.errors[0] ?? "" }),
    summary,
  };
}

// ---- bulk actions (students list selection bar) -------------------------

export type BulkActionState = { ok: boolean; message: string } | undefined;

function readSelectedIds(formData: FormData): string[] {
  return formData
    .getAll("ids")
    .filter(
      (value): value is string => typeof value === "string" && value.length > 0,
    );
}

export async function bulkSetStatusAction(
  _previousState: BulkActionState,
  formData: FormData,
): Promise<BulkActionState> {
  const user = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const translate = await getTranslations("Students");
  const ids = readSelectedIds(formData);
  const status = getField(formData, "status");
  if (ids.length === 0) {
    return { ok: false, message: translate("errors.bulkSelect") };
  }
  if (!STUDENT_STATUSES.includes(status as StudentStatus)) {
    return { ok: false, message: translate("errors.statusRequired") };
  }

  const uniqueIds = [...new Set(ids)];
  const existing = await prisma.student.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true },
  });
  if (existing.length !== uniqueIds.length) {
    return { ok: false, message: translate("errors.invalidValue") };
  }
  try {
    await updateStudentsStatus(uniqueIds, status as StudentStatus);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      return { ok: false, message: translate("errors.invalidValue") };
    }
    throw error;
  }
  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_STUDENT_STATUS,
    "Student",
    undefined,
    {
      status,
      count: uniqueIds.length,
      ids,
      operational: "bulkStudentStatus",
    },
  );
  return {
    ok: true,
    message: translate("errors.statusDone", {
      count: uniqueIds.length,
      status: translate(`status.${status}`),
    }),
  };
}

export async function bulkAssignDisciplinesAction(
  _previousState: BulkActionState,
  formData: FormData,
): Promise<BulkActionState> {
  const user = await requirePermission(PERMISSIONS.STUDENTS_EDIT);
  const translate = await getTranslations("Students");
  const ids = readSelectedIds(formData);
  const disciplineIds = formData
    .getAll("disciplineIds")
    .filter(
      (value): value is string => typeof value === "string" && value.length > 0,
    );
  if (ids.length === 0) {
    return { ok: false, message: translate("errors.bulkSelect") };
  }
  if (disciplineIds.length === 0) {
    return { ok: false, message: translate("errors.disciplineRequired") };
  }

  const uniqueIds = [...new Set(ids)];
  const uniqueDisciplineIds = [...new Set(disciplineIds)];
  const [existingStudents, validDisciplines] = await Promise.all([
    prisma.student.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true },
    }),
    prisma.discipline.findMany({
      where: { id: { in: uniqueDisciplineIds } },
      select: { id: true, name: true },
    }),
  ]);
  if (
    existingStudents.length !== uniqueIds.length ||
    validDisciplines.length === 0
  ) {
    return { ok: false, message: translate("errors.invalidValue") };
  }
  let added: number;
  try {
    added = await bulkAssignDisciplines(
      uniqueIds,
      validDisciplines.map((discipline) => discipline.id),
    );
  } catch (error: unknown) {
    if (isPrismaForeignKeyError(error)) {
      return { ok: false, message: translate("errors.invalidValue") };
    }
    throw error;
  }
  const disciplineNames = validDisciplines.map((discipline) => discipline.name);
  await logAudit(user.id, AUDIT_ACTIONS.UPDATE_STUDENT, "Student", undefined, {
    disciplines: validDisciplines.map((discipline) => discipline.id),
    disciplineNames,
    count: uniqueIds.length,
    ids,
    operational: "bulkStudentDisciplines",
  });
  return {
    ok: true,
    message:
      added > 0
        ? translate("errors.assigned", { count: added })
        : translate("errors.alreadyAssigned"),
  };
}

export async function bulkEnrollAction(
  _previousState: BulkActionState,
  formData: FormData,
): Promise<BulkActionState> {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const translate = await getTranslations("Students");
  const ids = readSelectedIds(formData);
  const planId = getField(formData, "planId");
  if (ids.length === 0) {
    return { ok: false, message: translate("errors.bulkSelect") };
  }
  if (!planId) {
    return { ok: false, message: translate("errors.planRequired") };
  }

  const plan = await prisma.membershipPlan.findUnique({
    where: { id: planId },
    select: { name: true },
  });
  if (!plan) {
    return { ok: false, message: translate("errors.planMissing") };
  }

  const uniqueIds = [...new Set(ids)];
  const existingStudents = await prisma.student.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true },
  });
  if (existingStudents.length !== uniqueIds.length) {
    return { ok: false, message: translate("errors.invalidValue") };
  }
  let results: Awaited<ReturnType<typeof enrollStudent>>[];
  try {
    results = await Promise.all(
      uniqueIds.map((studentId) =>
        enrollStudent({ studentId, planId, startDate: startOfToday() }),
      ),
    );
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error) || isPrismaForeignKeyError(error)) {
      return { ok: false, message: translate("errors.invalidValue") };
    }
    throw error;
  }
  const created = results.filter(
    (result) => result.outcome === "created",
  ).length;
  await logAudit(
    user.id,
    AUDIT_ACTIONS.CREATE_ENROLLMENT,
    "Enrollment",
    undefined,
    { planId, planName: plan.name, count: created, ids },
  );
  return {
    ok: true,
    message:
      created === uniqueIds.length
        ? translate("errors.enrolledAll", { count: created, plan: plan.name })
        : translate("errors.enrolledSome", {
            count: created,
            total: uniqueIds.length,
            plan: plan.name,
          }),
  };
}
