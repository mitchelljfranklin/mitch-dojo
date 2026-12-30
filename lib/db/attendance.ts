import {
  type AttendanceStatus,
  type Prisma,
} from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { ensureHistoricalSession } from "@/lib/db/sessions";
import {
  TRAINED_STATUSES,
  type AttendanceEntryInput,
} from "@/lib/schemas/attendance";

// Saves the attendance sheet for one session in a transaction. Only rows
// whose status actually changes are rewritten, so a notes-only save leaves
// existing QR CHECKIN rows (and their source/markedAt/markedById) untouched.
// A status change by staff stamps the row MANUAL (a QR CHECKIN row it
// overwrote is no longer a pure check-in).
export async function setSessionAttendance(
  sessionId: string,
  entries: AttendanceEntryInput[],
  markedById: string | null,
  notes?: string | null,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existingRows = await tx.attendance.findMany({
      where: { sessionId },
      select: { studentId: true, status: true },
    });
    const existingByStudent = new Map(
      existingRows.map((row) => [row.studentId, row.status]),
    );

    for (const entry of entries) {
      const existingStatus = existingByStudent.get(entry.studentId);
      if (existingStatus === entry.status) continue;
      await tx.attendance.upsert({
        where: {
          sessionId_studentId: { sessionId, studentId: entry.studentId },
        },
        update: {
          status: entry.status,
          source: "MANUAL",
          markedById,
          markedAt: new Date(),
        },
        create: {
          sessionId,
          studentId: entry.studentId,
          status: entry.status,
          source: "MANUAL",
          markedById,
        },
      });
    }
    if (notes !== undefined) {
      await tx.classSession.update({
        where: { id: sessionId },
        data: { notes },
      });
    }
  });
}

// Records one historical attendance entry, creating the session row when no
// session exists for the course on that date (historical backfill / imports).
// Never overwrites: an existing row for the student+session is reported back
// so callers can surface "already marked" instead of silently changing data.
export async function recordBackfillAttendance(
  input: {
    studentId: string;
    courseId: string;
    date: Date;
    status: AttendanceStatus;
    markedById: string | null;
  },
  tx?: Prisma.TransactionClient,
): Promise<
  | { outcome: "created"; sessionId: string }
  | {
      outcome: "already_recorded";
      sessionId: string;
      existingStatus: AttendanceStatus;
    }
> {
  const db = tx ?? prisma;
  const sessionId = await ensureHistoricalSession(
    input.courseId,
    input.date,
    tx,
  );

  const existing = await db.attendance.findUnique({
    where: { sessionId_studentId: { sessionId, studentId: input.studentId } },
    select: { status: true },
  });
  if (existing) {
    return {
      outcome: "already_recorded",
      sessionId,
      existingStatus: existing.status,
    };
  }

  await db.attendance.create({
    data: {
      sessionId,
      studentId: input.studentId,
      status: input.status,
      source: "MANUAL",
      markedById: input.markedById,
    },
  });
  return { outcome: "created", sessionId };
}

export type RosterEntry = {
  studentId: string;
  firstName: string;
  lastName: string;
  photoKey: string | null;
  status: AttendanceStatus | null;
  source: string;
};

// Students eligible for a session's attendance sheet: everyone training at
// the session's location with status ACTIVE or TRIAL (trials attend classes
// too), plus their existing attendance record if any.
export async function getSessionRoster(
  sessionId: string,
  options: { includeAll?: boolean } = {},
): Promise<{
  session: {
    id: string;
    date: Date;
    startTime: string;
    endTime: string;
    status: string;
    notes: string | null;
    courseName: string;
    courseId: string;
    disciplineName: string;
    locationName: string;
    locationId: string;
    trainerName: string | null;
  } | null;
  roster: RosterEntry[];
}> {
  const session = await prisma.classSession.findUnique({
    where: { id: sessionId },
    include: {
      course: {
        select: {
          id: true,
          name: true,
          disciplineId: true,
          discipline: { select: { name: true } },
          trainer: { select: { name: true } },
        },
      },
      location: { select: { id: true, name: true } },
    },
  });
  if (!session) return { session: null, roster: [] };

  // The roster is scoped to the course's discipline (a Judo sheet does not
  // list the Karate kids). `includeAll` is the drop-in escape hatch: show
  // every active/trial student at the location instead.
  const rosterStudents = await prisma.student.findMany({
    where: {
      status: { in: ["ACTIVE", "TRIAL"] },
      locations: { some: { locationId: session.locationId } },
      ...(options.includeAll
        ? {}
        : {
            disciplines: {
              some: { disciplineId: session.course.disciplineId },
            },
          }),
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: { id: true, firstName: true, lastName: true, photoKey: true },
  });

  const attendanceRows = await prisma.attendance.findMany({
    where: { sessionId },
  });
  const attendanceByStudent = new Map(
    attendanceRows.map((row) => [row.studentId, row]),
  );

  const roster: RosterEntry[] = rosterStudents.map((student) => ({
    studentId: student.id,
    firstName: student.firstName,
    lastName: student.lastName,
    photoKey: student.photoKey,
    status: attendanceByStudent.get(student.id)
      ?.status as AttendanceStatus | null,
    source: attendanceByStudent.get(student.id)?.source ?? "",
  }));

  return {
    session: {
      id: session.id,
      courseId: session.course.id,
      courseName: session.course.name,
      disciplineName: session.course.discipline.name,
      locationId: session.location.id,
      locationName: session.location.name,
      trainerName: session.course.trainer?.name ?? null,
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
      status: session.status,
      notes: session.notes,
    },
    roster,
  };
}

export type StudentAttendanceRow = {
  sessionId: string;
  courseName: string;
  locationName: string;
  date: Date;
  startTime: string;
  status: AttendanceStatus;
};

export async function getStudentRecentAttendance(
  studentId: string,
  limit = 10,
): Promise<StudentAttendanceRow[]> {
  const rows = await prisma.attendance.findMany({
    where: { studentId },
    orderBy: [{ session: { date: "desc" } }],
    take: limit,
    include: {
      session: {
        select: {
          id: true,
          date: true,
          startTime: true,
          course: { select: { name: true } },
          location: { select: { name: true } },
        },
      },
    },
  });

  return rows.map((row) => ({
    sessionId: row.session.id,
    courseName: row.session.course.name,
    locationName: row.session.location.name,
    date: row.session.date,
    startTime: row.session.startTime,
    status: row.status,
  }));
}

// Attendance counts for a batch of sessions (course detail page badges).
export async function getAttendanceCountsBySession(
  sessionIds: string[],
): Promise<Map<string, { total: number; trained: number }>> {
  if (sessionIds.length === 0) return new Map();

  const rows = await prisma.attendance.findMany({
    where: { sessionId: { in: sessionIds } },
    select: { sessionId: true, status: true },
  });

  const counts = new Map<string, { total: number; trained: number }>();
  for (const sessionId of sessionIds) {
    counts.set(sessionId, { total: 0, trained: 0 });
  }
  for (const row of rows) {
    const entry = counts.get(row.sessionId);
    if (!entry) continue;
    entry.total += 1;
    if (TRAINED_STATUSES.includes(row.status as never)) {
      entry.trained += 1;
    }
  }
  return counts;
}
