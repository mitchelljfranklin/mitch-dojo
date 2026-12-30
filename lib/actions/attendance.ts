"use server";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getTranslations } from "next-intl/server";
import {
  setSessionAttendance,
  recordBackfillAttendance,
} from "@/lib/db/attendance";
import { findStudentForImport } from "@/lib/db/students";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getField } from "@/lib/utils";
import {
  calendarDateUtcStart,
  todayCalendarDateUtc,
} from "@/lib/calendar-date";
import { prisma } from "@/lib/prisma";
import { parseCsvWithHeaders } from "@/lib/csv-parser";
import { attendanceImportIssueKey } from "@/lib/imports/csv-errors";
import {
  isPrismaForeignKeyError,
  isPrismaNotFoundError,
} from "@/lib/prisma-errors";
import {
  buildImportPreview,
  buildImportSummary,
  type ImportCommitState,
  type ImportPreviewRow,
  type ImportPreviewState,
} from "@/lib/imports/review";
import {
  attendanceBulkSchema,
  attendanceCsvRowSchema,
  pastAttendanceSchema,
  sessionNotesSchema,
  ATTENDANCE_STATUSES,
  type AttendanceStatusValue,
} from "@/lib/schemas/attendance";

export type AttendanceActionState =
  { ok: boolean; message: string } | undefined;

// Feeds useActionState — must not revalidatePath (see AGENTS.md); the client
// refreshes via useActionFeedback.
export async function saveAttendanceAction(
  _previousState: AttendanceActionState,
  formData: FormData,
): Promise<AttendanceActionState> {
  const user = await requirePermission(PERMISSIONS.ATTENDANCE_MARK);
  const translate = await getTranslations("Attendance.form");
  const sessionId = getField(formData, "sessionId");
  const session = await prisma.classSession.findUnique({
    where: { id: sessionId },
    select: {
      status: true,
      locationId: true,
      course: { select: { disciplineId: true } },
    },
  });
  if (!session) {
    return { ok: false, message: translate("notFound") };
  }
  if (session.status === "CANCELLED") {
    return { ok: false, message: translate("cancelledReadOnly") };
  }
  const includeAll = getField(formData, "includeAll") === "1";

  const studentIds = getField(formData, "studentIds")
    .split(",")
    .filter(Boolean);

  const entries = studentIds
    .map((studentId) => ({
      studentId,
      status: String(formData.get(`s_${studentId}`) ?? ""),
    }))
    .filter((entry) =>
      (ATTENDANCE_STATUSES as readonly string[]).includes(entry.status),
    );

  const parsed = attendanceBulkSchema.safeParse({ entries });
  const hasNotesField = formData.has("notes");
  const parsedNotes = hasNotesField
    ? sessionNotesSchema.safeParse(getField(formData, "notes"))
    : null;
  if (!parsed.success || (parsedNotes && !parsedNotes.success)) {
    return {
      ok: false,
      message: translate("invalid"),
    };
  }
  const notesValue = parsedNotes?.success
    ? parsedNotes.data.length > 0
      ? parsedNotes.data
      : null
    : undefined;

  const submittedIds = [
    ...new Set(parsed.data.entries.map((entry) => entry.studentId)),
  ];
  if (submittedIds.length > 0) {
    const eligibleStudents = await prisma.student.findMany({
      where: {
        id: { in: submittedIds },
        status: { in: ["ACTIVE", "TRIAL"] },
        locations: { some: { locationId: session.locationId } },
        ...(includeAll
          ? {}
          : {
              disciplines: {
                some: { disciplineId: session.course.disciplineId },
              },
            }),
      },
      select: { id: true },
    });
    if (eligibleStudents.length !== submittedIds.length) {
      return { ok: false, message: translate("notOnRoster") };
    }
  }

  await setSessionAttendance(
    sessionId,
    parsed.data.entries,
    user.id,
    notesValue,
  );

  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_ATTENDANCE,
    "ClassSession",
    sessionId,
    {
      entries: parsed.data.entries.length,
      ...(hasNotesField ? { notes: notesValue !== null } : {}),
    },
  );
  return { ok: true, message: translate("saved") };
}

export type PastAttendanceState =
  { error: string } | { ok: true; message: string } | undefined;

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function addPastAttendanceAction(
  previousState: PastAttendanceState,
  formData: FormData,
): Promise<PastAttendanceState> {
  const user = await requirePermission(PERMISSIONS.ATTENDANCE_MARK);
  const translate = await getTranslations("Attendance.past");
  const translateStatus = await getTranslations("Attendance.status");
  const studentId = getField(formData, "studentId");

  const parsed = pastAttendanceSchema.safeParse({
    courseId: getField(formData, "courseId"),
    date: getField(formData, "date"),
    status: getField(formData, "status") || "PRESENT",
  });
  if (!parsed.success) {
    return { error: translate("invalid") };
  }

  // Historical entries only — future sessions are generated, not backfilled.
  const date = calendarDateUtcStart(parsed.data.date);
  if (date > todayCalendarDateUtc()) {
    return { error: translate("future") };
  }

  const course = await prisma.course.findUnique({
    where: { id: parsed.data.courseId },
    select: { locationId: true },
  });
  if (!course) {
    return { error: translate("courseMissing") };
  }

  const membership = await prisma.studentLocation.findUnique({
    where: {
      studentId_locationId: {
        studentId,
        locationId: course.locationId,
      },
    },
  });
  if (!membership) {
    return {
      error: translate("location"),
    };
  }

  let result: Awaited<ReturnType<typeof recordBackfillAttendance>>;
  try {
    result = await recordBackfillAttendance({
      studentId,
      courseId: parsed.data.courseId,
      date,
      status: parsed.data.status,
      markedById: user.id,
    });
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error) || isPrismaForeignKeyError(error)) {
      return { error: translate("invalid") };
    }
    throw error;
  }
  if (result.outcome === "already_recorded") {
    return {
      error: translate("already", {
        status: translateStatus(result.existingStatus.toUpperCase()),
      }),
    };
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_ATTENDANCE,
    "ClassSession",
    result.sessionId,
    { studentId, source: "backfill" },
  );
  return { ok: true, message: translate("added") };
}

// --------------- CSV import (preview -> confirm) ---------------

type AttendanceParsedRow = {
  rowNumber: number;
  label: string;
  courseId: string;
  date: Date;
  status: AttendanceStatusValue;
  studentId: string;
};

async function analyzeAttendanceCsv(
  text: string,
  translate: (key: string, values?: Record<string, string | number>) => string,
  translateCommon: (key: string) => string,
) {
  const rows = parseCsvWithHeaders(text);
  if (rows.length === 0) {
    return { empty: true as const, preview: null, validRows: [] };
  }
  const courses = await prisma.course.findMany({
    select: { id: true, name: true, locationId: true },
  });
  const coursesByName = new Map<string, typeof courses>();
  for (const course of courses) {
    const key = course.name.trim().toLowerCase();
    const matches = coursesByName.get(key) ?? [];
    matches.push(course);
    coursesByName.set(key, matches);
  }

  const studentCache = new Map<
    string,
    Awaited<ReturnType<typeof findStudentForImport>>
  >();
  async function resolveStudent(
    email: string,
    firstName: string,
    lastName: string,
    locationId: string,
  ) {
    const key = `${email}|${firstName}|${lastName}|${locationId}`;
    const cached = studentCache.get(key);
    if (cached) return cached;
    const match = await findStudentForImport(
      { email, firstName, lastName },
      locationId,
    );
    studentCache.set(key, match);
    return match;
  }

  const today = todayCalendarDateUtc();
  const previewRows: ImportPreviewRow[] = [];
  const candidates: AttendanceParsedRow[] = [];

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const rowNumber = i + 2;
    const parsed = attendanceCsvRowSchema.safeParse({
      date: raw.date ?? "",
      course: raw.course ?? "",
      email: raw.email ?? raw.studentemail ?? "",
      firstName: raw.firstname ?? raw.firstName ?? "",
      lastName: raw.lastname ?? raw.lastName ?? "",
      status: raw.status ?? "",
    });
    const label = [
      raw.date,
      raw.course,
      raw.email ?? raw.studentemail ?? "",
      [raw.firstname ?? raw.firstName, raw.lastname ?? raw.lastName]
        .filter(Boolean)
        .join(" "),
    ]
      .filter(Boolean)
      .join(" · ");
    if (!parsed.success) {
      const message = translate("row", {
        row: rowNumber,
        message: translate(attendanceImportIssueKey(parsed.error.issues[0])),
      });
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [message],
      });
      continue;
    }

    const row = parsed.data;
    const courseMatches = coursesByName.get(row.course.toLowerCase()) ?? [];
    if (courseMatches.length === 0) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [
          translate("unknownCourse", { row: rowNumber, course: row.course }),
        ],
      });
      continue;
    }
    if (courseMatches.length > 1) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [
          translate("ambiguousCourse", {
            row: rowNumber,
            course: row.course,
          }),
        ],
      });
      continue;
    }
    const course = courseMatches[0]!;

    // Session dates are UTC midnight of the local calendar day everywhere
    // else (commit/backfill + ClassSession.date); parse the same way so
    // preview and commit agree in non-UTC timezones.
    const date = calendarDateUtcStart(row.date);
    if (date > today) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [translate("future", { row: rowNumber, date: row.date })],
      });
      continue;
    }

    if (
      row.status.length > 0 &&
      !(ATTENDANCE_STATUSES as readonly string[]).includes(row.status)
    ) {
      previewRows.push({
        rowNumber,
        label,
        status: "error",
        messages: [
          translate("unknownStatus", {
            row: rowNumber,
            status: row.status,
          }),
        ],
      });
      continue;
    }
    const status = (
      row.status.length > 0 ? row.status : "PRESENT"
    ) as AttendanceStatusValue;

    const match = await resolveStudent(
      row.email,
      row.firstName,
      row.lastName,
      course.locationId,
    );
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
      courseId: course.id,
      date,
      status,
      studentId: match.studentId,
    });
  }

  const existingAttendance =
    candidates.length > 0
      ? await prisma.attendance.findMany({
          where: {
            studentId: {
              in: [...new Set(candidates.map((row) => row.studentId))],
            },
            session: {
              courseId: {
                in: [...new Set(candidates.map((row) => row.courseId))],
              },
              date: { in: [...new Set(candidates.map((row) => row.date))] },
            },
          },
          select: {
            studentId: true,
            session: { select: { courseId: true, date: true } },
          },
        })
      : [];
  const existingKeys = new Set(
    existingAttendance.map(
      (row) =>
        `${row.studentId}|${row.session.courseId}|${row.session.date.getTime()}`,
    ),
  );
  const seenKeys = new Set<string>();
  const validRows: AttendanceParsedRow[] = [];
  for (const row of candidates) {
    const key = `${row.studentId}|${row.courseId}|${row.date.getTime()}`;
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

export async function previewAttendanceImportAction(
  _previousState: ImportPreviewState,
  formData: FormData,
): Promise<ImportPreviewState> {
  await requirePermission(PERMISSIONS.ATTENDANCE_MARK);
  const translate = await getTranslations("Attendance.import");
  const translateCommon = await getTranslations("Common.import");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: translate("missingFile") };
  }
  if (file.size > 1_000_000) {
    return { ok: false, error: translate("tooLarge") };
  }
  const analysis = await analyzeAttendanceCsv(
    await file.text(),
    translate,
    translateCommon,
  );
  if (analysis.empty || !analysis.preview) {
    return { ok: false, error: translate("noRows") };
  }
  return { ok: true, preview: analysis.preview };
}

export async function commitAttendanceImportAction(
  _previousState: ImportCommitState,
  formData: FormData,
): Promise<ImportCommitState> {
  const actor = await requirePermission(PERMISSIONS.ATTENDANCE_MARK);
  const translate = await getTranslations("Attendance.import");
  const translateCommon = await getTranslations("Common.import");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: translate("missingFile") };
  }
  if (file.size > 1_000_000) {
    return { ok: false, error: translate("tooLarge") };
  }
  const analysis = await analyzeAttendanceCsv(
    await file.text(),
    translate,
    translateCommon,
  );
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

  let imported = 0;
  let skipped = 0;
  try {
    await prisma.$transaction(
      async (tx) => {
        for (const row of analysis.validRows) {
          const result = await recordBackfillAttendance(
            {
              studentId: row.studentId,
              courseId: row.courseId,
              date: row.date,
              status: row.status,
              markedById: actor.id,
            },
            tx,
          );
          if (result.outcome === "created") imported++;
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
    created: imported,
    duplicates: analysis.preview.duplicates + skipped,
    failed: analysis.preview.errors,
    errors: analysis.preview.errorMessages,
  });

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.IMPORT_ATTENDANCE,
    "Course",
    undefined,
    {
      imported,
      skipped: summary.skipped,
      failed: summary.failed,
      operational: "attendanceImport",
    },
  );

  if (imported === 0 && summary.duplicates === 0) {
    return {
      ok: false,
      error: translate("none", { error: summary.errors[0] ?? "" }),
    };
  }
  return {
    ok: true,
    message: translate("imported", {
      imported,
      skipped: summary.duplicates,
    }),
    summary,
  };
}
