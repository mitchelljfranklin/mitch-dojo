import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createCourse } from "@/lib/db/courses";
import { createLocation } from "@/lib/db/locations";
import { createStudent, deleteStudent } from "@/lib/db/students";
import { ensureUpcomingSessions } from "@/lib/db/sessions";
import { createDiscipline } from "@/lib/db/belts";
import {
  getAttendanceCountsBySession,
  getSessionRoster,
  getStudentRecentAttendance,
  setSessionAttendance,
} from "@/lib/db/attendance";
import {
  checkInStudent,
  getCheckinPageData,
  getLocationIdByCheckinToken,
  regenerateCheckinToken,
  undoCheckinStudent,
} from "@/lib/db/checkin";
import type { AttendanceEntryInput } from "@/lib/schemas/attendance";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let disciplineId: string;
let otherDisciplineId: string;
let courseId: string;
let sessionTodayId: string;
let studentAId: string;
let studentBId: string;
let studentCId: string;
let studentDId: string;

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const location = await createLocation({
    name: `Attend Dojo ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 0,
  });
  locationId = location.id;

  const discipline = await createDiscipline(`Attend Disc ${suffix}`);
  disciplineId = discipline.id;
  const otherDiscipline = await createDiscipline(`Attend Other ${suffix}`);
  otherDisciplineId = otherDiscipline.id;

  studentAId = await createStudent({
    firstName: "Roster",
    lastName: `Alpha${suffix}`,
    email: null,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: null,
    guardianPhone: null,
    guardianRelationship: null,
    medicalMedications: null,
    medicalConditions: null,
    medicalInjuries: null,
    addressLine: null,
    city: null,
    state: null,
    postcode: null,
    country: null,
    status: "ACTIVE",
    notes: null,
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [disciplineId],
  });
  studentBId = await createStudent({
    firstName: "Trial",
    lastName: `Bravo${suffix}`,
    email: null,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: null,
    guardianPhone: null,
    guardianRelationship: null,
    medicalMedications: null,
    medicalConditions: null,
    medicalInjuries: null,
    addressLine: null,
    city: null,
    state: null,
    postcode: null,
    country: null,
    status: "TRIAL",
    notes: null,
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [disciplineId],
  });
  studentCId = await createStudent({
    firstName: "Elsewhere",
    lastName: `Charlie${suffix}`,
    email: null,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: null,
    guardianPhone: null,
    guardianRelationship: null,
    medicalMedications: null,
    medicalConditions: null,
    medicalInjuries: null,
    addressLine: null,
    city: null,
    state: null,
    postcode: null,
    country: null,
    status: "ACTIVE",
    notes: null,
    locationIds: [],
    primaryLocationId: "",
    disciplineIds: [disciplineId],
  });

  // Same location, DIFFERENT discipline — excluded from the discipline-scoped
  // roster but present under includeAll.
  studentDId = await createStudent({
    firstName: "Other",
    lastName: `Delta${suffix}`,
    email: null,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: null,
    guardianPhone: null,
    guardianRelationship: null,
    medicalMedications: null,
    medicalConditions: null,
    medicalInjuries: null,
    addressLine: null,
    city: null,
    state: null,
    postcode: null,
    country: null,
    status: "ACTIVE",
    notes: null,
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [otherDisciplineId],
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.attendance.deleteMany({
    where: { session: { locationId } },
  });
  if (studentAId) await deleteStudent(studentAId).catch(() => undefined);
  if (studentBId) await deleteStudent(studentBId).catch(() => undefined);
  if (studentCId) await deleteStudent(studentCId).catch(() => undefined);
  if (studentDId) await deleteStudent(studentDId).catch(() => undefined);
  await prisma.classSession.deleteMany({ where: { locationId } });
  await prisma.course.deleteMany({ where: { locationId } });
  await prisma.location.deleteMany({ where: { id: locationId } });
  await prisma.discipline
    .deleteMany({ where: { name: { contains: suffix } } })
    .catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("attendance data layer", () => {
  it("rosters active and trial students at the session's location", async () => {
    // Course with a slot TODAY so ensureUpcomingSessions creates one today.
    const todayWeekday = new Date().getDay();
    courseId = await createCourse({
      name: `Attendance Course ${suffix}`,
      description: null,
      locationId,
      disciplineId: disciplineId!,
      trainerId: null,
      isActive: true,
      trainingTimes: [
        {
          weekday: todayWeekday,
          startTime: "06:00",
          endTime: "07:00",
          trialBookable: true,
          capacity: null,
        },
      ],
    });

    const created = await ensureUpcomingSessions();
    expect(created).toBeGreaterThanOrEqual(1);

    const today = new Date(
      Date.UTC(
        new Date().getFullYear(),
        new Date().getMonth(),
        new Date().getDate(),
      ),
    );
    const session = await prisma.classSession.findFirst({
      where: { courseId, date: today },
    });
    expect(session).not.toBeNull();
    sessionTodayId = session!.id;

    const { roster } = await getSessionRoster(sessionTodayId!);
    const ids = roster.map((entry) => entry.studentId);
    // Discipline-scoped by default: the course's discipline students appear,
    // a different-discipline student at the same location does not.
    expect(ids).toContain(studentAId);
    expect(ids).toContain(studentBId);
    expect(ids).not.toContain(studentCId);
    expect(ids).not.toContain(studentDId);

    // The drop-in toggle widens to everyone at the location.
    const { roster: all } = await getSessionRoster(sessionTodayId!, {
      includeAll: true,
    });
    const allIds = all.map((entry) => entry.studentId);
    expect(allIds).toContain(studentDId);
    expect(allIds).not.toContain(studentCId);
  });

  it("upserts attendance and reports trained counts", async () => {
    const entries: AttendanceEntryInput[] = [
      { studentId: studentAId, status: "PRESENT" },
      { studentId: studentBId, status: "ABSENT" },
    ];
    await setSessionAttendance(sessionTodayId!, entries, null);

    const counts = await getAttendanceCountsBySession([sessionTodayId!]);
    expect(counts.get(sessionTodayId!)).toEqual({ total: 2, trained: 1 });

    // Saving again updates instead of duplicating.
    await setSessionAttendance(
      sessionTodayId!,
      [{ studentId: studentAId, status: "LATE" }],
      null,
    );
    const rows = await prisma.attendance.findMany({
      where: { sessionId: sessionTodayId!, studentId: studentAId },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("LATE");
  });

  it("keeps the CHECKIN source when staff later overwrite", async () => {
    // Start from a clean row: the earlier plain-save test left studentB
    // ABSENT by staff, which the kiosk now refuses to overwrite.
    await prisma.attendance.deleteMany({
      where: { sessionId: sessionTodayId!, studentId: studentBId },
    });
    const checkedIn = await checkInStudent(
      locationId,
      sessionTodayId!,
      studentBId,
    );
    expect(checkedIn.outcome).toBe("ok");
    const first = await prisma.attendance.findFirst({
      where: { sessionId: sessionTodayId!, studentId: studentBId },
    });
    expect(first?.source).toBe("CHECKIN");

    await setSessionAttendance(
      sessionTodayId!,
      [{ studentId: studentBId, status: "EXCUSED" }],
      null,
    );
    const overwritten = await prisma.attendance.findFirst({
      where: { sessionId: sessionTodayId!, studentId: studentBId },
    });
    expect(overwritten?.status).toBe("EXCUSED");
    expect(overwritten?.source).toBe("MANUAL");
  });

  it("preserves CHECKIN source and timestamp on a notes-only save", async () => {
    await prisma.attendance.deleteMany({
      where: { sessionId: sessionTodayId!, studentId: studentBId },
    });
    const checkinResult = await checkInStudent(
      locationId,
      sessionTodayId!,
      studentBId,
    );
    expect(checkinResult.outcome).toBe("ok");
    const before = await prisma.attendance.findFirstOrThrow({
      where: { sessionId: sessionTodayId!, studentId: studentBId },
    });
    expect(before.source).toBe("CHECKIN");
    expect(before.status).toBe("PRESENT");

    await setSessionAttendance(
      sessionTodayId!,
      [{ studentId: studentBId, status: "PRESENT" }],
      null,
      "Note only edit",
    );

    const after = await prisma.attendance.findFirstOrThrow({
      where: { sessionId: sessionTodayId!, studentId: studentBId },
    });
    expect(after.status).toBe("PRESENT");
    expect(after.source).toBe("CHECKIN");
    expect(after.markedAt.getTime()).toBe(before.markedAt.getTime());
    expect(after.markedById).toBe(before.markedById);

    const { session } = await getSessionRoster(sessionTodayId!);
    expect(session?.notes).toBe("Note only edit");
  });

  it("saves optional session notes and returns them with the roster", async () => {
    await setSessionAttendance(sessionTodayId!, [], null, "Focus on katas");
    const { session } = await getSessionRoster(sessionTodayId!);
    expect(session?.notes).toBe("Focus on katas");

    await setSessionAttendance(sessionTodayId!, [], null, null);
    const { session: cleared } = await getSessionRoster(sessionTodayId!);
    expect(cleared?.notes).toBeNull();
  });

  it("shows recent attendance on the student record", async () => {
    const rows = await getStudentRecentAttendance(studentAId);
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows[0]?.status).toBe("LATE");
  });
});

describe.skipIf(!hasTestDatabase)("public check-in", () => {
  it("issues, resolves, and rotates location tokens", async () => {
    const token = await regenerateCheckinToken(locationId);
    expect(await getLocationIdByCheckinToken(token)).toBe(locationId);

    const rotated = await regenerateCheckinToken(locationId);
    expect(rotated).not.toBe(token);
    expect(await getLocationIdByCheckinToken(token)).toBeNull();
    expect(await getLocationIdByCheckinToken(rotated)).toBe(locationId);
  });

  it("lists only today's scheduled sessions with checked-in state", async () => {
    const data = await getCheckinPageData(locationId);
    expect(data.locationName).toContain("Attend Dojo");
    expect(data.sessions).toHaveLength(1);
    const names = data.sessions[0]?.students.map((student) => student.name);
    expect(names?.some((name) => name.includes(`Alpha${suffix}`))).toBe(true);
    // A different-discipline student at the same location is not listed.
    expect(names?.some((name) => name.includes(`Delta${suffix}`))).toBe(false);
  });

  it("rejects check-ins for other locations, other days, and non-roster students", async () => {
    // Wrong location
    expect(
      await checkInStudent("other-location", sessionTodayId!, studentAId),
    ).toEqual({ outcome: "not_found" });
    // Student not at this location
    expect(
      await checkInStudent(locationId, sessionTodayId!, "missing-student"),
    ).toEqual({ outcome: "not_found" });
    // Student at this location but in a different discipline
    expect(
      await checkInStudent(locationId, sessionTodayId!, studentDId),
    ).toEqual({ outcome: "not_found" });

    // studentA already has a staff LATE mark: the kiosk reports that actual
    // row state instead of inventing a fresh timestamp or undo option.
    const result = await checkInStudent(
      locationId,
      sessionTodayId!,
      studentAId,
    );
    expect(result.outcome).toBe("ok");
    if (result.outcome === "ok") {
      expect(result.source).toBe("MANUAL");
      expect(result.canUndo).toBe(false);
      const row = await prisma.attendance.findUnique({
        where: {
          sessionId_studentId: {
            sessionId: sessionTodayId!,
            studentId: studentAId,
          },
        },
      });
      expect(result.markedAt).toBe(row?.markedAt.toISOString());
    }
  });

  it("never overwrites existing staff PRESENT/LATE/ABSENT/EXCUSED marks", async () => {
    for (const status of ["PRESENT", "LATE", "ABSENT", "EXCUSED"] as const) {
      // Start each iteration from a clean row so the staff entry is recorded
      // as MANUAL rather than preserving an unchanged CHECKIN row.
      await prisma.attendance.deleteMany({
        where: { sessionId: sessionTodayId!, studentId: studentBId },
      });
      await setSessionAttendance(
        sessionTodayId!,
        [{ studentId: studentBId, status }],
        null,
      );
      const before = await prisma.attendance.findUnique({
        where: {
          sessionId_studentId: {
            sessionId: sessionTodayId!,
            studentId: studentBId,
          },
        },
      });
      expect(before?.status).toBe(status);

      const result = await checkInStudent(
        locationId,
        sessionTodayId!,
        studentBId,
      );
      const after = await prisma.attendance.findUnique({
        where: {
          sessionId_studentId: {
            sessionId: sessionTodayId!,
            studentId: studentBId,
          },
        },
      });
      expect(after?.status).toBe(status);
      expect(after?.source).toBe("MANUAL");
      expect(after?.markedAt.toISOString()).toBe(
        before?.markedAt.toISOString(),
      );

      if (status === "ABSENT" || status === "EXCUSED") {
        expect(result).toEqual({ outcome: "manual" });
      } else {
        expect(result.outcome).toBe("ok");
        if (result.outcome === "ok") {
          expect(result.source).toBe("MANUAL");
          expect(result.canUndo).toBe(false);
          expect(result.markedAt).toBe(before?.markedAt.toISOString());
        }
      }
    }
  });

  it("undoes only a kiosk PRESENT/CHECKIN row inside the undo window", async () => {
    await prisma.attendance.deleteMany({
      where: { sessionId: sessionTodayId!, studentId: studentBId },
    });
    const checkedIn = await checkInStudent(
      locationId,
      sessionTodayId!,
      studentBId,
    );
    expect(checkedIn.outcome).toBe("ok");
    if (checkedIn.outcome === "ok") {
      expect(checkedIn.source).toBe("CHECKIN");
      expect(checkedIn.canUndo).toBe(true);
    }

    expect(
      await undoCheckinStudent(
        locationId,
        sessionTodayId!,
        studentBId,
        new Date(),
      ),
    ).toBe("ok");
    expect(
      await prisma.attendance.findUnique({
        where: {
          sessionId_studentId: {
            sessionId: sessionTodayId!,
            studentId: studentBId,
          },
        },
      }),
    ).toBeNull();

    // Outside the window the row is kept.
    const second = await checkInStudent(
      locationId,
      sessionTodayId!,
      studentBId,
    );
    expect(second.outcome).toBe("ok");
    const farFuture = new Date(Date.now() + 10 * 60 * 1000);
    expect(
      await undoCheckinStudent(
        locationId,
        sessionTodayId!,
        studentBId,
        farFuture,
      ),
    ).toBe("not_allowed");
    expect(
      await prisma.attendance.findUnique({
        where: {
          sessionId_studentId: {
            sessionId: sessionTodayId!,
            studentId: studentBId,
          },
        },
      }),
    ).not.toBeNull();

    // A staff PRESENT mark is never undoable by the kiosk. Start from a clean
    // row so the staff mark is recorded as MANUAL rather than preserving the
    // unchanged CHECKIN row.
    await prisma.attendance.deleteMany({
      where: { sessionId: sessionTodayId!, studentId: studentBId },
    });
    await setSessionAttendance(
      sessionTodayId!,
      [{ studentId: studentBId, status: "PRESENT" }],
      null,
    );
    expect(
      await undoCheckinStudent(
        locationId,
        sessionTodayId!,
        studentBId,
        new Date(),
      ),
    ).toBe("not_allowed");
    expect(
      (
        await prisma.attendance.findUnique({
          where: {
            sessionId_studentId: {
              sessionId: sessionTodayId!,
              studentId: studentBId,
            },
          },
        })
      )?.source,
    ).toBe("MANUAL");
  });

  it("refuses check-in on a cancelled session", async () => {
    await prisma.attendance.deleteMany({
      where: { sessionId: sessionTodayId!, studentId: studentBId },
    });
    await prisma.classSession.update({
      where: { id: sessionTodayId! },
      data: { status: "CANCELLED" },
    });
    try {
      expect(
        await checkInStudent(locationId, sessionTodayId!, studentBId),
      ).toEqual({ outcome: "not_found" });
    } finally {
      await prisma.classSession.update({
        where: { id: sessionTodayId! },
        data: { status: "SCHEDULED" },
      });
    }
  });

  it("rejects tokens, page data and check-ins for a deactivated location", async () => {
    const token = await regenerateCheckinToken(locationId);
    await prisma.location.update({
      where: { id: locationId },
      data: { isActive: false },
    });
    try {
      expect(await getLocationIdByCheckinToken(token)).toBeNull();
      const data = await getCheckinPageData(locationId);
      expect(data.locationName).toBeNull();
      expect(data.sessions).toHaveLength(0);
      expect(
        await checkInStudent(locationId, sessionTodayId!, studentAId),
      ).toEqual({ outcome: "not_found" });
    } finally {
      await prisma.location.update({
        where: { id: locationId },
        data: { isActive: true },
      });
    }
  });
});
