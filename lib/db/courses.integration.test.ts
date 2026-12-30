import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  createCourse,
  deleteCourse,
  getCourse,
  getCourseRosterSnapshot,
  listCourses,
  listTrainerScheduleSlots,
  updateCourse,
} from "@/lib/db/courses";
import { createLocation, deleteLocation } from "@/lib/db/locations";
import {
  createTrainer,
  deleteTrainer,
  listLinkableUsers,
  updateTrainer,
} from "@/lib/db/trainers";
import { ensureUpcomingSessions, getWeeklySchedule } from "@/lib/db/sessions";
import type { TrainerInput } from "@/lib/schemas/trainer";
import type { CourseFormInput } from "@/lib/schemas/course";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationAId: string;
let locationBId: string;
let courseId: string;
let disciplineId: string;

function trainerInput(name: string): TrainerInput {
  return {
    name,
    email: null,
    phone: null,
    bio: null,
    isActive: true,
    userId: null,
  };
}

function courseInput(overrides?: Partial<CourseFormInput>): CourseFormInput {
  return {
    name: `Karate Basics ${suffix}`,
    description: null,
    locationId: locationAId,
    disciplineId: typeof disciplineId === "string" ? disciplineId : "",
    trainerId: null,
    isActive: true,
    trainingTimes: [
      {
        weekday: 1,
        startTime: "17:00",
        endTime: "18:00",
        trialBookable: true,
        capacity: null,
      },
      {
        weekday: 3,
        startTime: "17:00",
        endTime: "18:00",
        trialBookable: true,
        capacity: null,
      },
    ],
    ...overrides,
  };
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const discipline = await prisma.discipline.upsert({
    where: { name: `Discipline ${suffix}` },
    update: {},
    create: { name: `Discipline ${suffix}` },
  });
  disciplineId = discipline.id;
  const locationA = await createLocation({
    name: `Class Main ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 0,
  });
  const locationB = await createLocation({
    name: `Class North ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 1,
  });
  locationAId = locationA.id;
  locationBId = locationB.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.classSession.deleteMany({
    where: { course: { locationId: { in: [locationAId, locationBId] } } },
  });
  await prisma.trainingTime.deleteMany({
    where: { course: { locationId: { in: [locationAId, locationBId] } } },
  });
  await prisma.course.deleteMany({
    where: { locationId: { in: [locationAId, locationBId] } },
  });
  await prisma.trainer.deleteMany({
    where: { name: { contains: suffix } },
  });
  await prisma.discipline
    .delete({ where: { id: disciplineId } })
    .catch(() => undefined);
  await deleteLocation(locationAId).catch(() => undefined);
  await deleteLocation(locationBId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("trainers data layer", () => {
  it("creates a trainer and links a user account at most once", async () => {
    const trainer = await createTrainer(trainerInput(`Sensei A ${suffix}`));
    const existingRole = await prisma.role.findFirst({ select: { id: true } });
    const role =
      existingRole ??
      (await prisma.role.create({
        data: {
          name: `Trainer Test Role ${suffix}`,
          permissions: [],
          isSystem: false,
        },
        select: { id: true },
      }));
    const user = await prisma.user.create({
      data: {
        email: `trainer-${suffix}@example.test`,
        name: "Trainer User",
        passwordHash: "x",
        roleId: role.id,
      },
    });

    const updated = await updateTrainer(trainer.id, {
      ...trainerInput(`Sensei A ${suffix}`),
      userId: user.id,
    });
    expect(updated.userId).toBe(user.id);

    // The linked user is returned with its trainer id so the edit picker can
    // show it; the UI hides users linked to *other* trainers.
    const linkable = await listLinkableUsers();
    const entry = linkable.find((candidate) => candidate.id === user.id);
    expect(entry?.linkedTrainerId).toBe(trainer.id);

    // Deleting the trainer keeps the user (SetNull).
    await deleteTrainer(trainer.id);
    const stillThere = await prisma.user.findUnique({
      where: { id: user.id },
    });
    expect(stillThere).not.toBeNull();

    await prisma.user.delete({ where: { id: user.id } });
    if (!existingRole) {
      await prisma.role.delete({ where: { id: role.id } });
    }
  });
});

describe.skipIf(!hasTestDatabase)("courses data layer", () => {
  it("creates a course with weekly slots", async () => {
    const trainer = await createTrainer(trainerInput(`Sensei B ${suffix}`));
    courseId = await createCourse(courseInput({ trainerId: trainer.id }));

    const course = await getCourse(courseId);
    expect(course).not.toBeNull();
    expect(course?.trainingTimes).toHaveLength(2);
    expect(course?.trainer?.id).toBe(trainer.id);
  });

  it("lists courses with location and trainer names", async () => {
    const { courses } = await listCourses({ locationId: locationAId });
    const found = courses.find((entry) => entry.id === courseId);
    expect(found).toBeDefined();
    expect(found?.locationName).toContain("Class Main");
    expect(found?.weeklySlotCount).toBe(2);
    expect(found?.schedule).toHaveLength(2);
    expect(found?.disciplineName).toBeTruthy();
    expect(found?.trialBookableSlotCount).toBeGreaterThanOrEqual(0);
    expect(found?.eligibleRosterCount).toBeGreaterThanOrEqual(0);

    const rosterStudent = await prisma.student.create({
      data: {
        firstName: "Roster",
        lastName: `Course${suffix}`,
        status: "ACTIVE",
        locations: { create: { locationId: locationAId, isPrimary: true } },
        disciplines: { create: { disciplineId } },
      },
    });
    try {
      const roster = await getCourseRosterSnapshot(locationAId, disciplineId);
      expect(roster.totalCount).toBeGreaterThanOrEqual(1);
      expect(
        roster.students.some((student) => student.id === rosterStudent.id),
      ).toBe(true);
    } finally {
      await prisma.student
        .delete({ where: { id: rosterStudent.id } })
        .catch(() => undefined);
    }
  });

  it("updates course fields and weekly slots", async () => {
    await updateCourse(
      courseId,
      courseInput({
        locationId: locationBId,
        trainingTimes: [
          {
            weekday: 5,
            startTime: "18:30",
            endTime: "19:30",
            trialBookable: true,
            capacity: null,
          },
        ],
      }),
    );

    const course = await getCourse(courseId);
    expect(course?.locationId).toBe(locationBId);
    expect(course?.trainingTimes).toHaveLength(1);
    expect(course?.trainingTimes[0]?.weekday).toBe(5);
  });

  it("generates upcoming sessions idempotently and denormalises location", async () => {
    const createdFirst = await ensureUpcomingSessions();
    expect(createdFirst).toBeGreaterThanOrEqual(1);

    const createdAgain = await ensureUpcomingSessions();
    expect(createdAgain).toBe(0);

    const sessions = await prisma.classSession.findMany({
      where: { courseId },
    });
    expect(sessions.length).toBeGreaterThanOrEqual(1);
    // Sessions carry the location the course had when they were generated.
    for (const session of sessions) {
      expect(session.locationId).toBe(locationBId);
      expect(session.status).toBe("SCHEDULED");
    }
  });

  it("exposes the weekly schedule across courses", async () => {
    const schedule = await getWeeklySchedule();
    const own = schedule.filter((slot) => slot.courseId === courseId);
    expect(own.length).toBe(1);
    expect(own[0]?.locationName).toContain("Class North");
  });

  it("preserves slot identity and future session state when editing a course", async () => {
    const editableCourseId = await createCourse(
      courseInput({
        name: `Editable Course ${suffix}`,
        trainingTimes: [
          {
            weekday: 1,
            startTime: "17:00",
            endTime: "18:00",
            trialBookable: true,
            capacity: null,
          },
        ],
      }),
    );
    let trialStudentId: string | null = null;
    try {
      const slot = await prisma.trainingTime.findFirstOrThrow({
        where: { courseId: editableCourseId, weekday: 1, startTime: "17:00" },
      });
      const trialStudent = await prisma.student.create({
        data: {
          firstName: "Trial",
          lastName: `Slot${suffix}`,
          status: "TRIAL",
          trialTrainingTimeId: slot.id,
        },
        select: { id: true },
      });
      trialStudentId = trialStudent.id;

      const today = new Date();
      const baseDate = new Date(
        Date.UTC(
          today.getUTCFullYear(),
          today.getUTCMonth(),
          today.getUTCDate(),
        ),
      );
      const offsetToMonday = (1 - baseDate.getUTCDay() + 7) % 7 || 7;
      baseDate.setUTCDate(baseDate.getUTCDate() + offsetToMonday);
      const secondDate = new Date(baseDate);
      secondDate.setUTCDate(secondDate.getUTCDate() + 7);
      const thirdDate = new Date(baseDate);
      thirdDate.setUTCDate(thirdDate.getUTCDate() + 14);

      const createSession = (
        date: Date,
        overrides?: {
          status?: "SCHEDULED" | "CANCELLED";
          notes?: string | null;
        },
      ) =>
        prisma.classSession.create({
          data: {
            courseId: editableCourseId,
            locationId: locationAId,
            date,
            startTime: "17:00",
            endTime: "18:00",
            status: overrides?.status ?? "SCHEDULED",
            notes: overrides?.notes ?? null,
            cancelledAt: overrides?.status === "CANCELLED" ? new Date() : null,
          },
          select: { id: true },
        });

      const cancelled = await createSession(baseDate, {
        status: "CANCELLED",
      });
      const noted = await createSession(secondDate, { notes: "Bring mats" });
      const pristine = await createSession(thirdDate);

      await updateCourse(
        editableCourseId,
        courseInput({
          name: `Editable Course ${suffix}`,
          locationId: locationBId,
          trainingTimes: [
            {
              weekday: 1,
              startTime: "17:00",
              endTime: "18:30",
              trialBookable: true,
              capacity: 4,
            },
          ],
        }),
      );

      await expect(
        updateCourse(
          editableCourseId,
          courseInput({
            name: `Duplicate rejected ${suffix}`,
            locationId: locationBId,
            trainingTimes: [
              {
                weekday: 1,
                startTime: "17:00",
                endTime: "18:45",
                trialBookable: true,
                capacity: null,
              },
              {
                weekday: 1,
                startTime: "17:00",
                endTime: "19:00",
                trialBookable: true,
                capacity: null,
              },
            ],
          }),
        ),
      ).rejects.toThrow(/weekly slot with that day and start time/i);
      expect(
        await prisma.course.findUniqueOrThrow({
          where: { id: editableCourseId },
          select: { name: true },
        }),
      ).toEqual({ name: `Editable Course ${suffix}` });

      const updatedSlot = await prisma.trainingTime.findUniqueOrThrow({
        where: { id: slot.id },
      });
      expect(updatedSlot.endTime).toBe("18:30");
      expect(updatedSlot.capacity).toBe(4);
      expect(
        await prisma.trainingTime.count({
          where: { courseId: editableCourseId },
        }),
      ).toBe(1);

      const updatedTrial = await prisma.student.findUniqueOrThrow({
        where: { id: trialStudent.id },
        select: { trialTrainingTimeId: true },
      });
      expect(updatedTrial.trialTrainingTimeId).toBe(slot.id);

      const cancelledAfter = await prisma.classSession.findUnique({
        where: { id: cancelled.id },
      });
      expect(cancelledAfter?.status).toBe("CANCELLED");
      expect(cancelledAfter?.locationId).toBe(locationAId);
      expect(cancelledAfter?.endTime).toBe("18:00");

      const notedAfter = await prisma.classSession.findUnique({
        where: { id: noted.id },
      });
      expect(notedAfter?.notes).toBe("Bring mats");
      expect(notedAfter?.locationId).toBe(locationAId);
      expect(notedAfter?.endTime).toBe("18:00");

      const pristineAfter = await prisma.classSession.findUnique({
        where: { id: pristine.id },
      });
      expect(pristineAfter?.locationId).toBe(locationBId);
      expect(pristineAfter?.endTime).toBe("18:30");

      await updateCourse(
        editableCourseId,
        courseInput({
          name: `Editable Course ${suffix}`,
          locationId: locationBId,
          trainingTimes: [],
        }),
      );
      expect(
        await prisma.trainingTime.count({
          where: { courseId: editableCourseId },
        }),
      ).toBe(0);
      expect(
        await prisma.classSession.findUnique({ where: { id: cancelled.id } }),
      ).not.toBeNull();
      expect(
        await prisma.classSession.findUnique({ where: { id: noted.id } }),
      ).not.toBeNull();
      expect(
        await prisma.classSession.findUnique({ where: { id: pristine.id } }),
      ).toBeNull();
    } finally {
      if (trialStudentId) {
        await prisma.student
          .delete({ where: { id: trialStudentId } })
          .catch(() => undefined);
      }
      await deleteCourse(editableCourseId).catch(() => undefined);
    }
  });

  it("cancels pristine sessions when a course moves into a calendar break", async () => {
    const relocatedCourseId = await createCourse(
      courseInput({
        name: `Relocated Course ${suffix}`,
        trainingTimes: [
          {
            weekday: 1,
            startTime: "17:00",
            endTime: "18:00",
            trialBookable: true,
            capacity: null,
          },
        ],
      }),
    );
    let breakId: string | null = null;
    try {
      const today = new Date();
      const sessionDate = new Date(
        Date.UTC(
          today.getUTCFullYear(),
          today.getUTCMonth(),
          today.getUTCDate(),
        ),
      );
      const offsetToMonday = (1 - sessionDate.getUTCDay() + 7) % 7 || 7;
      sessionDate.setUTCDate(sessionDate.getUTCDate() + offsetToMonday);
      const session = await prisma.classSession.create({
        data: {
          courseId: relocatedCourseId,
          locationId: locationAId,
          date: sessionDate,
          startTime: "17:00",
          endTime: "18:00",
        },
        select: { id: true },
      });
      const calendarBreak = await prisma.calendarBreak.create({
        data: {
          name: `Closed North ${suffix}`,
          locationId: locationBId,
          startDate: sessionDate,
          endDate: sessionDate,
        },
        select: { id: true },
      });
      breakId = calendarBreak.id;

      await updateCourse(
        relocatedCourseId,
        courseInput({
          name: `Relocated Course ${suffix}`,
          locationId: locationBId,
          trainingTimes: [
            {
              weekday: 1,
              startTime: "17:00",
              endTime: "18:00",
              trialBookable: true,
              capacity: null,
            },
          ],
        }),
      );

      const updated = await prisma.classSession.findUniqueOrThrow({
        where: { id: session.id },
      });
      expect(updated.status).toBe("CANCELLED");
      expect(updated.cancelledAt).not.toBeNull();
      expect(updated.cancelledByBreakId).toBe(calendarBreak.id);
      expect(updated.locationId).toBe(locationBId);
    } finally {
      await deleteCourse(relocatedCourseId).catch(() => undefined);
      if (breakId) {
        await prisma.calendarBreak
          .delete({ where: { id: breakId } })
          .catch(() => undefined);
      }
    }
  });

  it("excludes inactive courses from trainer overlap hints", async () => {
    const trainer = await createTrainer(
      trainerInput(`Sensei Overlap ${suffix}`),
    );
    const inactiveCourseId = await createCourse(
      courseInput({
        name: `Inactive Overlap ${suffix}`,
        trainerId: trainer.id,
        isActive: false,
        trainingTimes: [
          {
            weekday: 2,
            startTime: "18:00",
            endTime: "19:00",
            trialBookable: true,
            capacity: null,
          },
        ],
      }),
    );
    try {
      const activeSlots = await listTrainerScheduleSlots();
      expect(
        activeSlots.some((slot) => slot.courseId === inactiveCourseId),
      ).toBe(false);

      await updateCourse(inactiveCourseId, {
        ...courseInput({
          name: `Active Overlap ${suffix}`,
          trainerId: trainer.id,
          isActive: true,
        }),
        trainingTimes: [
          {
            weekday: 2,
            startTime: "18:00",
            endTime: "19:00",
            trialBookable: true,
            capacity: null,
          },
        ],
      });
      const withActive = await listTrainerScheduleSlots();
      expect(
        withActive.some((slot) => slot.courseId === inactiveCourseId),
      ).toBe(true);
    } finally {
      await deleteCourse(inactiveCourseId);
    }
  });

  it("refuses to delete a course that has attendance history", async () => {
    const historyCourseId = await createCourse(
      courseInput({
        name: `History Course ${suffix}`,
        trainingTimes: [
          {
            weekday: 1,
            startTime: "17:00",
            endTime: "18:00",
            trialBookable: true,
            capacity: null,
          },
        ],
      }),
    );
    let historyStudentId: string | null = null;
    try {
      const historyStudent = await prisma.student.create({
        data: {
          firstName: "History",
          lastName: `Keep${suffix}`,
          status: "ACTIVE",
        },
        select: { id: true },
      });
      historyStudentId = historyStudent.id;
      const session = await prisma.classSession.create({
        data: {
          courseId: historyCourseId,
          locationId: locationAId,
          date: new Date("2026-01-05T00:00:00.000Z"),
          startTime: "17:00",
          endTime: "18:00",
        },
        select: { id: true },
      });
      const attendance = await prisma.attendance.create({
        data: {
          sessionId: session.id,
          studentId: historyStudent.id,
          status: "PRESENT",
        },
        select: { id: true },
      });

      await expect(deleteCourse(historyCourseId)).rejects.toThrow(
        /attendance history/i,
      );
      expect(
        await prisma.course.findUnique({ where: { id: historyCourseId } }),
      ).not.toBeNull();
      expect(
        await prisma.classSession.findUnique({ where: { id: session.id } }),
      ).not.toBeNull();
      expect(
        await prisma.attendance.count({ where: { sessionId: session.id } }),
      ).toBe(1);

      await prisma.attendance.delete({ where: { id: attendance.id } });
      await deleteCourse(historyCourseId);
      expect(
        await prisma.course.findUnique({ where: { id: historyCourseId } }),
      ).toBeNull();
    } finally {
      if (historyStudentId) {
        await prisma.student
          .delete({ where: { id: historyStudentId } })
          .catch(() => undefined);
      }
      await deleteCourse(historyCourseId).catch(() => undefined);
    }
  });

  it("deletes a course with its slots and sessions", async () => {
    await deleteCourse(courseId);
    expect(await getCourse(courseId)).toBeNull();
    const remaining = await prisma.classSession.count({
      where: { courseId },
    });
    expect(remaining).toBe(0);
    courseId = "";
  });
});
