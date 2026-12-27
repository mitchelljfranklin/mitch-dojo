import { prisma } from "@/lib/prisma";
import { getStudentSuspension } from "@/lib/db/memberships";
import { hasOutstandingAgreements } from "@/lib/db/agreements";
import { getMembershipsSettings } from "@/lib/settings";
import { logSystemAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { canUndoCheckin, isCheckedInStatus } from "@/lib/checkin-rules";

// Raw check-in capability token stored per location (like mitch-risk portal
// links): the QR/link needs to embed the token, so it must be retrievable.
// Regenerating invalidates the previous QR/link immediately.
export async function regenerateCheckinToken(
  locationId: string,
): Promise<string> {
  const token = generateToken();
  await prisma.location.update({
    where: { id: locationId },
    data: { checkinToken: token },
  });
  return token;
}

export async function getLocationIdByCheckinToken(
  token: string,
): Promise<string | null> {
  const location = await prisma.location.findUnique({
    where: { checkinToken: token },
    select: { id: true, isActive: true },
  });
  if (!location || !location.isActive) return null;
  return location.id;
}

export async function getCheckinToken(
  locationId: string,
): Promise<string | null> {
  const location = await prisma.location.findUnique({
    where: { id: locationId },
    select: { checkinToken: true },
  });
  return location?.checkinToken ?? null;
}

function utcMidnightOf(date: Date): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

export type CheckinSession = {
  id: string;
  courseName: string;
  disciplineName: string;
  trainerName: string | null;
  startTime: string;
  endTime: string;
  students: {
    studentId: string;
    name: string;
    checkedIn: boolean;
    markedAt: string | null;
    canUndo: boolean;
    // A staff ABSENT/EXCUSED mark: shown as already recorded and not tappable
    // by the kiosk (the write path refuses it too).
    blockedByStaff: boolean;
  }[];
};

// The public check-in page payload: today's scheduled sessions at one
// location, each with its tap-to-check-in roster.
export async function getCheckinPageData(
  locationId: string,
  now: Date = new Date(),
): Promise<{
  locationName: string | null;
  sessions: CheckinSession[];
}> {
  const location = await prisma.location.findUnique({
    where: { id: locationId },
    select: { name: true, isActive: true },
  });
  if (!location || !location.isActive) {
    return { locationName: null, sessions: [] };
  }

  const today = utcMidnightOf(now);

  const sessions = await prisma.classSession.findMany({
    where: { locationId, date: today, status: "SCHEDULED" },
    orderBy: { startTime: "asc" },
    include: {
      course: {
        select: {
          name: true,
          disciplineId: true,
          discipline: { select: { name: true } },
          trainer: { select: { name: true } },
        },
      },
    },
  });

  // Roster scoped to each session's course discipline (same rule as the
  // attendance sheet) — a member only taps in under a class they train.
  const rosterStudents = await prisma.student.findMany({
    where: {
      status: { in: ["ACTIVE", "TRIAL"] },
      locations: { some: { locationId } },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      disciplines: { select: { disciplineId: true } },
    },
  });

  const attendanceRows = await prisma.attendance.findMany({
    where: {
      sessionId: { in: sessions.map((session) => session.id) },
    },
    select: {
      sessionId: true,
      studentId: true,
      status: true,
      source: true,
      markedAt: true,
    },
  });
  const attendanceByKey = new Map(
    attendanceRows.map((row) => [`${row.sessionId}|${row.studentId}`, row]),
  );

  return {
    locationName: location.name,
    sessions: sessions.map((session) => ({
      id: session.id,
      courseName: session.course.name,
      disciplineName: session.course.discipline.name,
      trainerName: session.course.trainer?.name ?? null,
      startTime: session.startTime,
      endTime: session.endTime,
      students: rosterStudents
        .filter((student) =>
          student.disciplines.some(
            (link) => link.disciplineId === session.course.disciplineId,
          ),
        )
        .map((student) => {
          const row = attendanceByKey.get(`${session.id}|${student.id}`);
          const checkedIn = Boolean(row && isCheckedInStatus(row.status));
          const blockedByStaff = Boolean(row && !isCheckedInStatus(row.status));
          return {
            studentId: student.id,
            name: `${student.firstName} ${student.lastName}`,
            checkedIn,
            markedAt: checkedIn && row ? row.markedAt.toISOString() : null,
            canUndo: canUndoCheckin(row),
            blockedByStaff,
          };
        }),
    })),
  };
}

type CheckinRow = {
  status: string;
  source: string;
  markedAt: Date;
};

export type CheckinResult =
  | {
      outcome: "ok";
      markedAt: string;
      source: string;
      canUndo: boolean;
    }
  | { outcome: "not_found" }
  | { outcome: "suspended" }
  | { outcome: "agreements" }
  | { outcome: "manual" };

function okResult(row: CheckinRow): CheckinResult {
  return {
    outcome: "ok",
    markedAt: row.markedAt.toISOString(),
    source: row.source,
    canUndo: canUndoCheckin(row),
  };
}

// Public check-in: records a PRESENT for one roster student on one of the
// location's sessions. Callers must have validated the token; this re-checks
// the session/student against the location before writing. Existing staff
// marks (MANUAL/LATE/EXCUSED/ABSENT) are never overwritten: a non-present
// staff mark blocks the kiosk check-in, and an existing present/late row is
// left exactly as recorded (returning its real timestamp/source/undo state).
export async function checkInStudent(
  locationId: string,
  sessionId: string,
  studentId: string,
): Promise<CheckinResult> {
  const activeLocation = await prisma.location.findFirst({
    where: { id: locationId, isActive: true },
    select: { id: true },
  });
  if (!activeLocation) return { outcome: "not_found" };


  const session = await prisma.classSession.findUnique({
    where: { id: sessionId },
    select: {
      locationId: true,
      status: true,
      date: true,
      course: { select: { disciplineId: true } },
    },
  });
  if (!session || session.locationId !== locationId) {
    return { outcome: "not_found" };
  }
  // A cancelled session isn't held — refuse a stale form or crafted POST.
  if (session.status !== "SCHEDULED") return { outcome: "not_found" };

  const today = utcMidnightOf(new Date());
  if (session.date.getTime() !== today.getTime()) {
    return { outcome: "not_found" };
  }

  const student = await prisma.student.findFirst({
    where: {
      id: studentId,
      status: { in: ["ACTIVE", "TRIAL"] },
      locations: { some: { locationId } },
      // Roster scope: the session's discipline only (matches the kiosk list).
      disciplines: { some: { disciplineId: session.course.disciplineId } },
    },
    select: { id: true },
  });
  if (!student) return { outcome: "not_found" };

  // Overdue memberships block self-service check-in (Settings → Memberships
  // sets the threshold; 0 disables). Staff can still mark attendance manually.
  const suspension = await getStudentSuspension(studentId);
  if (suspension.suspended) return { outcome: "suspended" };

  // Optional agreement gate (Settings → Memberships): when on, an unsigned or
  // stale enabled agreement refuses self-service check-in. Staff marking
  // attendance manually is never gated.
  const memberships = await getMembershipsSettings();
  if (
    memberships.blockCheckinOnOutstandingAgreements &&
    (await hasOutstandingAgreements(studentId))
  ) {
    return { outcome: "agreements" };
  }

  const existing = await prisma.attendance.findUnique({
    where: { sessionId_studentId: { sessionId, studentId } },
    select: { status: true, source: true, markedAt: true },
  });
  if (existing) {
    // Already present/late (staff or kiosk): keep the original row untouched
    // and report its real state so the UI shows the true time/undo state.
    if (isCheckedInStatus(existing.status)) return okResult(existing);
    // Excused/absent staff mark: the kiosk must not clobber it.
    return { outcome: "manual" };
  }

  let created: CheckinRow;
  try {
    created = await prisma.attendance.create({
      data: {
        sessionId,
        studentId,
        status: "PRESENT",
        source: "CHECKIN",
      },
      select: { status: true, source: true, markedAt: true },
    });
  } catch (error: unknown) {
    // A double tap (or a racing staff mark) won the create race — re-read the
    // winner: a staff ABSENT/EXCUSED row stays protected as "manual", while an
    // existing present/late row reports its actual state.
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      const racing = await prisma.attendance.findUnique({
        where: { sessionId_studentId: { sessionId, studentId } },
        select: { status: true, source: true, markedAt: true },
      });
      if (racing && isCheckedInStatus(racing.status)) return okResult(racing);
      return { outcome: "manual" };
    }
    throw error;
  }

  // Anonymous public writes are auditable like the booking path.
  await logSystemAudit(
    AUDIT_ACTIONS.UPDATE_ATTENDANCE,
    "ClassSession",
    sessionId,
    { studentId, source: "CHECKIN" },
  );

  return okResult(created);
}

// Guarded kiosk undo: removes ONLY a PRESENT row created by CHECKIN within the
// undo window. Staff marks and older check-ins are refused and kept intact.
export async function undoCheckinStudent(
  locationId: string,
  sessionId: string,
  studentId: string,
  now: Date = new Date(),
): Promise<"ok" | "not_found" | "not_allowed"> {
  const session = await prisma.classSession.findUnique({
    where: { id: sessionId },
    select: { locationId: true, date: true },
  });
  if (!session || session.locationId !== locationId) return "not_found";
  const today = utcMidnightOf(now);
  if (session.date.getTime() !== today.getTime()) return "not_found";

  const row = await prisma.attendance.findUnique({
    where: { sessionId_studentId: { sessionId, studentId } },
    select: { id: true, status: true, source: true, markedAt: true },
  });
  if (!row) return "not_found";
  if (!canUndoCheckin(row, now)) return "not_allowed";

  const deleted = await prisma.attendance.deleteMany({
    where: { id: row.id, status: "PRESENT", source: "CHECKIN" },
  });
  if (deleted.count === 0) return "not_allowed";

  await logSystemAudit(
    AUDIT_ACTIONS.UPDATE_ATTENDANCE,
    "ClassSession",
    sessionId,
    { studentId, source: "CHECKIN", action: "undo" },
  );

  return "ok";
}

// URL-safe 32-byte token, same entropy class as the auth tokens.
function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}
