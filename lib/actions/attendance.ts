"use server";

import { requirePermission, getCurrentUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getTranslations } from "next-intl/server";
import {
  setSessionAttendance,
  recordBackfillAttendance,
} from "@/lib/db/attendance";
import { ensureHistoricalSession } from "@/lib/db/sessions";
import { findStudentForImport } from "@/lib/db/students";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getField } from "@/lib/utils";
import { prisma } from "@/lib/prisma";
import { parseCsvWithHeaders } from "@/lib/csv-parser";
import { attendanceImportIssueKey } from "@/lib/imports/csv-errors";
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
    select: { status: true },
  });
  if (!session) {
    return { ok: false, message: translate("notFound") };
  }
  if (session.status === "CANCELLED") {
    return { ok: false, message: translate("cancelledReadOnly") };
  }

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
  const date = new Date(`${parsed.data.date}T00:00:00`);
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  if (date > endOfToday) {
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

  const result = await recordBackfillAttendance({
    studentId,
    courseId: parsed.data.courseId,
    date,
    status: parsed.data.status,
    markedById: user.id,
  });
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

export type AttendanceImportState =
  { ok: true; message: string } | { ok: false; error: string } | undefined;

// Feeds useActionState — must not revalidatePath (see AGENTS.md).
export async function importAttendanceAction(
  previousState: AttendanceImportState,
  formData: FormData,
): Promise<AttendanceImportState> {
  const actor = await requirePermission(PERMISSIONS.ATTENDANCE_MARK);
  const translate = await getTranslations("Attendance.import");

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

  const courses = await prisma.course.findMany({
    select: { id: true, name: true, locationId: true },
  });
  const courseByName = new Map(
    courses.map((course) => [course.name.toLowerCase(), course]),
  );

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

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  const rowErrors: string[] = [];
  const validRows: {
    courseId: string;
    date: Date;
    status: AttendanceStatusValue;
    studentId: string;
  }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const parsed = attendanceCsvRowSchema.safeParse({
      date: raw.date ?? "",
      course: raw.course ?? "",
      email: raw.email ?? raw.studentemail ?? "",
      firstName: raw.firstname ?? raw.firstName ?? "",
      lastName: raw.lastname ?? raw.lastName ?? "",
      status: raw.status ?? "",
    });
    if (!parsed.success) {
      const message = translate(
        attendanceImportIssueKey(parsed.error.issues[0]),
      );
      rowErrors.push(translate("row", { row: i + 2, message }));
      continue;
    }

    const row = parsed.data;
    const course = courseByName.get(row.course.toLowerCase());
    if (!course) {
      rowErrors.push(
        translate("unknownCourse", { row: i + 2, course: row.course }),
      );
      continue;
    }

    const date = new Date(`${row.date}T00:00:00`);
    if (date > endOfToday) {
      rowErrors.push(translate("future", { row: i + 2, date: row.date }));
      continue;
    }

    if (
      row.status.length > 0 &&
      !(ATTENDANCE_STATUSES as readonly string[]).includes(row.status)
    ) {
      rowErrors.push(
        translate("unknownStatus", { row: i + 2, status: row.status }),
      );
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
      rowErrors.push(translate(errorKey, { row: i + 2 }));
      continue;
    }

    validRows.push({
      courseId: course.id,
      date,
      status,
      studentId: match.studentId,
    });
  }

  let imported = 0;
  let skipped = 0;
  for (const row of validRows) {
    const result = await recordBackfillAttendance({
      studentId: row.studentId,
      courseId: row.courseId,
      date: row.date,
      status: row.status,
      markedById: actor.id,
    });
    if (result.outcome === "created") imported++;
    else skipped++;
  }

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.IMPORT_ATTENDANCE,
    "Course",
    undefined,
    { imported, skipped },
  );

  if (imported > 0 || skipped > 0) {
    return {
      ok: true,
      message: translate("imported", { imported, skipped }),
    };
  }
  return {
    ok: false,
    error: translate("none", { error: rowErrors[0] ?? "unknown" }),
  };
}
