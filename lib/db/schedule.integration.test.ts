import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import { createLocation, deleteLocation } from "@/lib/db/locations";
import { createStudent, deleteStudent } from "@/lib/db/students";
import {
  getLearnerSchedule,
  getLearnerScheduleContext,
  getLearnerUpcomingSessions,
  getLearnerWeeklySchedule,
} from "@/lib/db/schedule";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let otherLocationId: string;
let disciplineId: string;
let otherDisciplineId: string;
let courseId: string;
let studentId: string;

const NOW = new Date(2026, 0, 5, 12, 0, 0);

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const location = await createLocation({
    name: `Schedule Dojo ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 70,
  });
  locationId = location.id;
  const otherLocation = await createLocation({
    name: `Schedule Other ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 71,
  });
  otherLocationId = otherLocation.id;

  const discipline = await createDiscipline(`Schedule Karate ${suffix}`);
  disciplineId = discipline.id;
  const otherDiscipline = await createDiscipline(`Schedule Judo ${suffix}`);
  otherDisciplineId = otherDiscipline.id;

  const trainer = await prisma.trainer.create({
    data: { name: `Schedule Sensei ${suffix}` },
  });

  const course = await prisma.course.create({
    data: {
      name: `Schedule Course ${suffix}`,
      locationId,
      disciplineId,
      trainerId: trainer.id,
      trainingTimes: {
        create: [
          { weekday: 3, startTime: "18:00", endTime: "19:30" },
          { weekday: 1, startTime: "06:30", endTime: "07:30" },
        ],
      },
    },
  });
  courseId = course.id;

  // A course at another location and a course in another discipline must not
  // appear in this learner's derived schedule.
  await prisma.course.create({
    data: {
      name: `Schedule Elsewhere ${suffix}`,
      locationId: otherLocationId,
      disciplineId,
      trainingTimes: {
        create: [{ weekday: 2, startTime: "18:00", endTime: "19:00" }],
      },
    },
  });
  await prisma.course.create({
    data: {
      name: `Schedule Judo ${suffix}`,
      locationId,
      disciplineId: otherDisciplineId,
      trainingTimes: {
        create: [{ weekday: 4, startTime: "18:00", endTime: "19:00" }],
      },
    },
  });
  // Inactive courses are filtered out even when they match.
  await prisma.course.create({
    data: {
      name: `Schedule Inactive ${suffix}`,
      locationId,
      disciplineId,
      isActive: false,
      trainingTimes: {
        create: [{ weekday: 5, startTime: "18:00", endTime: "19:00" }],
      },
    },
  });

  studentId = await createStudent({
    firstName: "Schedule",
    lastName: `Member${suffix}`,
    email: `schedule-${suffix}@example.test`,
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

  await prisma.classSession.createMany({
    data: [
      {
        courseId,
        locationId,
        date: new Date(Date.UTC(2026, 0, 5)),
        startTime: "11:00",
        endTime: "12:00",
      },
      {
        courseId,
        locationId,
        date: new Date(Date.UTC(2026, 0, 5)),
        startTime: "12:00",
        endTime: "13:00",
      },
      {
        courseId,
        locationId,
        date: new Date(Date.UTC(2026, 0, 5)),
        startTime: "13:00",
        endTime: "14:00",
      },
      {
        courseId,
        locationId,
        date: new Date(Date.UTC(2026, 0, 6)),
        startTime: "18:00",
        endTime: "19:30",
      },
      {
        courseId,
        locationId,
        date: new Date(Date.UTC(2026, 0, 7)),
        startTime: "18:00",
        endTime: "19:30",
        status: "CANCELLED",
      },
      {
        courseId,
        locationId,
        date: new Date(Date.UTC(2026, 0, 25)),
        startTime: "18:00",
        endTime: "19:30",
      },
    ],
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  if (studentId) await deleteStudent(studentId).catch(() => undefined);
  await prisma.classSession
    .deleteMany({ where: { course: { name: { contains: suffix } } } })
    .catch(() => undefined);
  await prisma.course
    .deleteMany({ where: { name: { contains: suffix } } })
    .catch(() => undefined);
  await prisma.trainer
    .deleteMany({ where: { name: { contains: suffix } } })
    .catch(() => undefined);
  if (disciplineId) await deleteDiscipline(disciplineId).catch(() => undefined);
  if (otherDisciplineId)
    await deleteDiscipline(otherDisciplineId).catch(() => undefined);
  if (locationId) await deleteLocation(locationId).catch(() => undefined);
  if (otherLocationId)
    await deleteLocation(otherLocationId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("learner schedule derivation", () => {
  it("derives the weekly timetable from the learner's disciplines and locations", async () => {
    const slots = await getLearnerWeeklySchedule(studentId);

    expect(slots).toHaveLength(2);
    expect(slots.map((slot) => slot.courseName)).toEqual([
      `Schedule Course ${suffix}`,
      `Schedule Course ${suffix}`,
    ]);
    expect(slots.map((slot) => slot.weekday)).toEqual([1, 3]);
    expect(slots[0]?.startTime).toBe("06:30");
    expect(slots[0]?.locationName).toBe(`Schedule Dojo ${suffix}`);
    expect(slots[0]?.trainerName).toBe(`Schedule Sensei ${suffix}`);
  });

  it("lists upcoming scheduled sessions inside the horizon only", async () => {
    const sessions = await getLearnerUpcomingSessions(studentId, { now: NOW });

    expect(sessions).toHaveLength(2);
    expect(sessions.map((session) => session.startTime)).toEqual([
      "13:00",
      "18:00",
    ]);
    expect(sessions[0]?.date.toISOString()).toBe("2026-01-05T00:00:00.000Z");
    expect(sessions[1]?.date.toISOString()).toBe("2026-01-06T00:00:00.000Z");
    expect(sessions[1]?.status).toBe("SCHEDULED");
    expect(sessions[1]?.courseName).toBe(`Schedule Course ${suffix}`);
    expect(sessions[1]?.trainerName).toBe(`Schedule Sensei ${suffix}`);
  });

  it("excludes today's sessions that have already started", async () => {
    const sessions = await getLearnerUpcomingSessions(studentId, {
      now: NOW,
      includeCancelled: true,
    });

    expect(
      sessions
        .filter((session) => session.date.getTime() === Date.UTC(2026, 0, 5))
        .map((session) => session.startTime),
    ).toEqual(["13:00"]);
  });

  it("includes cancelled sessions with their status when asked", async () => {
    const sessions = await getLearnerUpcomingSessions(studentId, {
      now: NOW,
      includeCancelled: true,
    });

    expect(sessions).toHaveLength(3);
    expect(sessions.map((session) => session.status)).toEqual([
      "SCHEDULED",
      "SCHEDULED",
      "CANCELLED",
    ]);
  });

  it("returns the active student's name, disciplines and locations as schedule context", async () => {
    expect(await getLearnerScheduleContext(studentId)).toEqual({
      studentName: `Schedule Member${suffix}`,
      disciplineNames: [`Schedule Karate ${suffix}`],
      locationNames: [`Schedule Dojo ${suffix}`],
    });
    expect(await getLearnerScheduleContext("missing-student")).toBeNull();
  });

  it("returns an empty schedule for a learner with no disciplines", async () => {
    const noDiscipline = await createStudent({
      firstName: "No",
      lastName: `Schedule${suffix}`,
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
      disciplineIds: [],
    });

    try {
      const schedule = await getLearnerSchedule(noDiscipline, { now: NOW });
      expect(schedule.weekly).toEqual([]);
      expect(schedule.upcoming).toEqual([]);
      expect(schedule.hasClassScope).toBe(false);
    } finally {
      await deleteStudent(noDiscipline).catch(() => undefined);
    }
  });
});
