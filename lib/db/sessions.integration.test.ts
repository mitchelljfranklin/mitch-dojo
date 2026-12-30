import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  getScheduleFilterOptions,
  getWeeklySchedule,
  listSessions,
  listWeekCancelledSessions,
} from "@/lib/db/sessions";
import { createLocation, deleteLocation } from "@/lib/db/locations";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import { createStudent, deleteStudent } from "@/lib/db/students";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let disciplineId: string;
let courseId: string;
let studentId: string;

function daysFromToday(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const location = await createLocation({
    name: `Sessions Dojo ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 60,
  });
  locationId = location.id;
  const discipline = await createDiscipline(`Sessions Karate ${suffix}`);
  disciplineId = discipline.id;
  const course = await prisma.course.create({
    data: { name: `Sessions Course ${suffix}`, locationId, disciplineId },
  });
  courseId = course.id;
  studentId = await createStudent({
    firstName: "Session",
    lastName: `Kid${suffix}`,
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
    notes: null,
    status: "ACTIVE",
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [disciplineId],
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.attendance.deleteMany({ where: { session: { courseId } } });
  await prisma.classSession.deleteMany({ where: { courseId } });
  await prisma.course
    .delete({ where: { id: courseId } })
    .catch(() => undefined);
  if (studentId) await deleteStudent(studentId).catch(() => undefined);
  await deleteDiscipline(disciplineId).catch(() => undefined);
  await deleteLocation(locationId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("listSessions", () => {
  it("returns a true totalCount beyond the page size and paginates", async () => {
    // 8 past sessions — more than one page of 3.
    const created: string[] = [];
    for (let index = 1; index <= 8; index++) {
      const session = await prisma.classSession.create({
        data: {
          courseId,
          locationId,
          date: daysFromToday(-index * 2),
          startTime: "18:00",
          endTime: "19:00",
        },
      });
      created.push(session.id);
    }

    const firstPage = await listSessions({
      courseId,
      fromDate: daysFromToday(-20),
      toDate: daysFromToday(0),
      page: 1,
      pageSize: 3,
    });
    expect(firstPage.totalCount).toBe(8);
    expect(firstPage.sessions).toHaveLength(3);
    // Ordered oldest-first: the first row is the earliest in the window.
    expect(firstPage.sessions[0]!.date.getTime()).toBeLessThan(
      firstPage.sessions[1]!.date.getTime(),
    );

    const lastPage = await listSessions({
      courseId,
      fromDate: daysFromToday(-20),
      toDate: daysFromToday(0),
      page: 3,
      pageSize: 3,
    });
    expect(lastPage.sessions).toHaveLength(2);
  });

  it("ignores invalid dates and page numbers instead of failing the query", async () => {
    const result = await listSessions({
      courseId,
      fromDate: new Date("not-a-date"),
      toDate: new Date(Number.NaN),
      page: Number.NaN,
      pageSize: Number.POSITIVE_INFINITY,
    });

    expect(result.totalCount).toBeGreaterThan(0);
    expect(result.sessions.length).toBeGreaterThan(0);
  });

  it("reports marked and trained counts per session", async () => {
    const session = await prisma.classSession.create({
      data: {
        courseId,
        locationId,
        date: daysFromToday(-1),
        startTime: "18:00",
        endTime: "19:00",
      },
    });
    await prisma.attendance.create({
      data: {
        sessionId: session.id,
        studentId,
        status: "PRESENT",
      },
    });

    const result = await listSessions({
      courseId,
      fromDate: daysFromToday(-2),
      toDate: daysFromToday(0),
    });
    const ours = result.sessions.find((row) => row.id === session.id);
    expect(ours?.marked).toBe(1);
    expect(ours?.trained).toBe(1);
    expect(ours?.eligible).toBeGreaterThanOrEqual(1);
    expect(ours?.cancelledByBreakName).toBeNull();
  });

  it("exposes the calendar break that cancelled a session", async () => {
    const calendarBreak = await prisma.calendarBreak.create({
      data: {
        name: `Winter break ${suffix}`,
        startDate: daysFromToday(-10),
        endDate: daysFromToday(-9),
      },
    });
    const session = await prisma.classSession.create({
      data: {
        courseId,
        locationId,
        date: daysFromToday(-9),
        startTime: "22:00",
        endTime: "23:00",
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelledByBreakId: calendarBreak.id,
      },
    });

    const result = await listSessions({
      courseId,
      fromDate: daysFromToday(-10),
      toDate: daysFromToday(-9),
    });
    const ours = result.sessions.find((row) => row.id === session.id);
    expect(ours?.cancelledByBreakName).toBe(`Winter break ${suffix}`);

    const cancelledWeek = await listWeekCancelledSessions(daysFromToday(-9));
    expect(
      cancelledWeek.some(
        (row) =>
          row.id === session.id &&
          row.cancelledByBreakName === `Winter break ${suffix}`,
      ),
    ).toBe(true);

    await prisma.classSession.delete({ where: { id: session.id } });
    await prisma.calendarBreak.delete({ where: { id: calendarBreak.id } });
  });

  it("returns weekly schedule fields and filters by location/discipline", async () => {
    const trainingTime = await prisma.trainingTime.create({
      data: {
        courseId,
        weekday: 3,
        startTime: "17:00",
        endTime: "18:00",
        trialBookable: false,
        capacity: 8,
      },
    });
    const slots = await getWeeklySchedule({ locationId, disciplineId });
    const ours = slots.find((slot) => slot.id === trainingTime.id);
    expect(ours).toMatchObject({
      courseId,
      disciplineName: `Sessions Karate ${suffix}`,
      trialBookable: false,
      capacity: 8,
    });
    const options = await getScheduleFilterOptions();
    expect(options.locations.some((row) => row.id === locationId)).toBe(true);
    expect(options.disciplines.some((row) => row.id === disciplineId)).toBe(
      true,
    );

    await prisma.trainingTime.delete({ where: { id: trainingTime.id } });
  });

  it("filters sessions needing marking to scheduled sessions with no attendance", async () => {
    const unmarked = await prisma.classSession.create({
      data: {
        courseId,
        locationId,
        date: daysFromToday(-4),
        startTime: "20:00",
        endTime: "21:00",
      },
    });
    const marked = await prisma.classSession.create({
      data: {
        courseId,
        locationId,
        date: daysFromToday(-4),
        startTime: "20:30",
        endTime: "21:30",
      },
    });
    await prisma.attendance.create({
      data: { sessionId: marked.id, studentId, status: "ABSENT" },
    });

    const result = await listSessions({
      needsMarking: true,
      fromDate: daysFromToday(-7),
      toDate: daysFromToday(0),
      pageSize: 100,
    });
    expect(result.sessions.some((row) => row.id === unmarked.id)).toBe(true);
    expect(result.sessions.some((row) => row.id === marked.id)).toBe(false);

    await prisma.attendance.deleteMany({ where: { sessionId: marked.id } });
    await prisma.classSession.deleteMany({
      where: { id: { in: [unmarked.id, marked.id] } },
    });
  });

  it("filters by location and excludes out-of-range dates", async () => {
    const result = await listSessions({
      courseId,
      fromDate: daysFromToday(-30),
      toDate: daysFromToday(30),
      locationId,
    });
    expect(result.totalCount).toBeGreaterThanOrEqual(9);
    expect(
      result.sessions.every((session) => session.locationName.includes(suffix)),
    ).toBe(true);

    const outOfRange = await listSessions({
      courseId,
      fromDate: daysFromToday(-400),
      toDate: daysFromToday(-300),
      locationId,
    });
    expect(outOfRange.totalCount).toBe(0);
  });

  it("treats the ALL sentinel as no location filter", async () => {
    const all = await listSessions({
      courseId,
      fromDate: daysFromToday(-30),
      toDate: daysFromToday(30),
      locationId: "ALL",
    });
    const none = await listSessions({
      courseId,
      fromDate: daysFromToday(-30),
      toDate: daysFromToday(30),
    });
    expect(all.totalCount).toBe(none.totalCount);
    expect(all.totalCount).toBeGreaterThanOrEqual(9);
  });

  it("filters by status", async () => {
    const session = await prisma.classSession.create({
      data: {
        courseId,
        locationId,
        date: daysFromToday(-3),
        startTime: "21:00",
        endTime: "22:00",
      },
    });
    await prisma.classSession.update({
      where: { id: session.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });

    const cancelled = await listSessions({
      courseId,
      fromDate: daysFromToday(-30),
      toDate: daysFromToday(30),
      status: "CANCELLED",
    });
    expect(cancelled.sessions.every((row) => row.status === "CANCELLED")).toBe(
      true,
    );
    expect(cancelled.sessions.some((row) => row.id === session.id)).toBe(true);

    const scheduled = await listSessions({
      courseId,
      fromDate: daysFromToday(-30),
      toDate: daysFromToday(30),
      status: "SCHEDULED",
    });
    expect(scheduled.sessions.some((row) => row.id === session.id)).toBe(false);
  });

  it("does not force SCHEDULED when needsMarking is combined with CANCELLED", async () => {
    const cancelled = await prisma.classSession.create({
      data: {
        courseId,
        locationId,
        date: daysFromToday(-5),
        startTime: "23:00",
        endTime: "23:30",
        status: "CANCELLED",
        cancelledAt: new Date(),
      },
    });
    const result = await listSessions({
      needsMarking: true,
      status: "CANCELLED",
      fromDate: daysFromToday(-7),
      toDate: daysFromToday(0),
      pageSize: 100,
    });
    expect(result.sessions.every((row) => row.status === "CANCELLED")).toBe(
      true,
    );
    expect(result.sessions.some((row) => row.id === cancelled.id)).toBe(true);

    await prisma.classSession.delete({ where: { id: cancelled.id } });
  });

  it("filters by course-name fragment with a correct totalCount", async () => {
    const otherLocation = await createLocation({
      name: `Sessions Other Dojo ${suffix}`,
      address: null,
      phone: null,
      email: null,
      isActive: true,
      sortOrder: 61,
    });
    const otherCourse = await prisma.course.create({
      data: {
        name: `Weekend Sparring ${suffix}`,
        locationId: otherLocation.id,
        disciplineId,
      },
    });
    await prisma.classSession.create({
      data: {
        courseId: otherCourse.id,
        locationId: otherLocation.id,
        date: daysFromToday(-2),
        startTime: "12:00",
        endTime: "13:00",
      },
    });

    const matched = await listSessions({
      fromDate: daysFromToday(-30),
      toDate: daysFromToday(30),
      courseNameContains: "sparring",
      page: 1,
      pageSize: 25,
    });
    expect(matched.totalCount).toBe(1);
    expect(matched.sessions).toHaveLength(1);
    expect(matched.sessions[0]!.courseName).toContain("Weekend Sparring");

    const partial = await listSessions({
      fromDate: daysFromToday(-30),
      toDate: daysFromToday(30),
      courseNameContains: `Sessions Course ${suffix}`.slice(0, 12),
      page: 1,
      pageSize: 25,
    });
    expect(
      partial.sessions.every((row) =>
        row.courseName
          .toLowerCase()
          .includes(`Sessions Course ${suffix}`.slice(0, 12).toLowerCase()),
      ),
    ).toBe(true);

    await prisma.classSession.deleteMany({
      where: { courseId: otherCourse.id },
    });
    await prisma.course.delete({ where: { id: otherCourse.id } });
    await deleteLocation(otherLocation.id);
  });
});
