import { type Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import {
  hasDuplicateTrainingTimeKey,
  type CourseFormInput,
} from "@/lib/schemas/course";

export const COURSE_SORTS = {
  name: "Name (A–Z)",
  location: "Location",
  newest: "Newest",
} as const;

export type CourseSort = keyof typeof COURSE_SORTS;

const DEFAULT_PAGE_SIZE = 25;

function courseOrderBy(
  sort: CourseSort | undefined,
): Prisma.CourseOrderByWithRelationInput[] {
  switch (sort) {
    case "location":
      return [{ location: { name: "asc" } }, { name: "asc" }];
    case "newest":
      return [{ createdAt: "desc" }];
    default:
      return [{ name: "asc" }];
  }
}

export type CourseListFilters = {
  query?: string;
  locationId?: string;
  trainerId?: string;
  sort?: CourseSort;
  page?: number;
  pageSize?: number;
};

export type CourseScheduleSlot = {
  weekday: number;
  startTime: string;
  endTime: string;
  trialBookable: boolean;
  capacity: number | null;
};

export type CourseNextSession = {
  id: string;
  date: Date;
  startTime: string;
};

export type CourseListResult = {
  courses: {
    id: string;
    name: string;
    description: string | null;
    isActive: boolean;
    locationId: string;
    disciplineId: string;
    locationName: string;
    disciplineName: string;
    trainerName: string | null;
    trainerId: string | null;
    weeklySlotCount: number;
    schedule: CourseScheduleSlot[];
    trialBookableSlotCount: number;
    nextSession: CourseNextSession | null;
    eligibleRosterCount: number;
  }[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export async function listCourses(
  filters?: CourseListFilters,
): Promise<CourseListResult> {
  const where: Prisma.CourseWhereInput = {};

  if (filters?.query) {
    const term = filters.query;
    where.OR = [
      { name: { contains: term, mode: "insensitive" } },
      { description: { contains: term, mode: "insensitive" } },
    ];
  }
  if (filters?.locationId) {
    where.locationId = filters.locationId;
  }
  if (filters?.trainerId) {
    where.trainerId = filters.trainerId;
  }

  const page = filters?.page ?? 1;
  const pageSize = filters?.pageSize ?? DEFAULT_PAGE_SIZE;

  const [rows, totalCount] = await Promise.all([
    prisma.course.findMany({
      where,
      take: pageSize,
      skip: (page - 1) * pageSize,
      orderBy: courseOrderBy(filters?.sort),
      include: {
        location: { select: { name: true } },
        discipline: { select: { name: true } },
        trainer: { select: { name: true } },
        trainingTimes: {
          select: {
            weekday: true,
            startTime: true,
            endTime: true,
            trialBookable: true,
            capacity: true,
          },
          orderBy: [{ weekday: "asc" }, { startTime: "asc" }],
        },
      },
    }),
    prisma.course.count({ where }),
  ]);

  const courseIds = rows.map((course) => course.id);
  const locationIds = [...new Set(rows.map((course) => course.locationId))];
  const disciplineIds = [...new Set(rows.map((course) => course.disciplineId))];
  const now = new Date();
  const today = new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
  );

  const [upcomingSessions, eligibleStudents] =
    rows.length > 0
      ? await Promise.all([
          prisma.classSession.findMany({
            where: {
              courseId: { in: courseIds },
              status: "SCHEDULED",
              date: { gte: today },
            },
            orderBy: [{ date: "asc" }, { startTime: "asc" }],
            select: {
              id: true,
              courseId: true,
              date: true,
              startTime: true,
            },
          }),
          prisma.student.findMany({
            where: {
              status: { in: ["ACTIVE", "TRIAL"] },
              locations: { some: { locationId: { in: locationIds } } },
              disciplines: { some: { disciplineId: { in: disciplineIds } } },
            },
            select: {
              locations: { select: { locationId: true } },
              disciplines: { select: { disciplineId: true } },
            },
          }),
        ])
      : [[], []];

  const nextSessionByCourse = new Map<string, CourseNextSession>();
  for (const session of upcomingSessions) {
    if (nextSessionByCourse.has(session.courseId)) continue;
    nextSessionByCourse.set(session.courseId, {
      id: session.id,
      date: session.date,
      startTime: session.startTime,
    });
  }

  const pairKeys = new Set(
    rows.map((course) => `${course.locationId}|${course.disciplineId}`),
  );
  const eligibleCounts = new Map<string, number>();
  for (const student of eligibleStudents) {
    for (const location of student.locations) {
      for (const discipline of student.disciplines) {
        const key = `${location.locationId}|${discipline.disciplineId}`;
        if (!pairKeys.has(key)) continue;
        eligibleCounts.set(key, (eligibleCounts.get(key) ?? 0) + 1);
      }
    }
  }

  const courses = rows.map((course) => ({
    id: course.id,
    name: course.name,
    description: course.description,
    isActive: course.isActive,
    locationId: course.locationId,
    disciplineId: course.disciplineId,
    locationName: course.location.name,
    disciplineName: course.discipline.name,
    trainerName: course.trainer?.name ?? null,
    trainerId: course.trainerId,
    weeklySlotCount: course.trainingTimes.length,
    schedule: course.trainingTimes,
    trialBookableSlotCount: course.trainingTimes.filter(
      (slot) => slot.trialBookable,
    ).length,
    nextSession: nextSessionByCourse.get(course.id) ?? null,
    eligibleRosterCount:
      eligibleCounts.get(`${course.locationId}|${course.disciplineId}`) ?? 0,
  }));

  return { courses, totalCount, page, pageSize };
}

export type CourseRosterSnapshot = {
  totalCount: number;
  students: { id: string; firstName: string; lastName: string }[];
};

export async function getCourseRosterSnapshot(
  locationId: string,
  disciplineId: string,
  limit = 10,
): Promise<CourseRosterSnapshot> {
  const where = {
    status: { in: ["ACTIVE", "TRIAL"] as ("ACTIVE" | "TRIAL")[] },
    locations: { some: { locationId } },
    disciplines: { some: { disciplineId } },
  };
  const [students, totalCount] = await Promise.all([
    prisma.student.findMany({
      where,
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      take: limit,
    }),
    prisma.student.count({ where }),
  ]);
  return { totalCount, students };
}

export async function listTrainerScheduleSlots(): Promise<
  {
    courseId: string;
    courseName: string;
    trainerId: string;
    weekday: number;
    startTime: string;
    endTime: string;
  }[]
> {
  const courses = await prisma.course.findMany({
    where: {
      isActive: true,
      trainerId: { not: null },
      trainingTimes: { some: {} },
    },
    select: {
      id: true,
      name: true,
      trainerId: true,
      trainingTimes: {
        select: { weekday: true, startTime: true, endTime: true },
      },
    },
  });
  return courses.flatMap((course) =>
    course.trainerId
      ? course.trainingTimes.map((slot) => ({
          courseId: course.id,
          courseName: course.name,
          trainerId: course.trainerId!,
          weekday: slot.weekday,
          startTime: slot.startTime,
          endTime: slot.endTime,
        }))
      : [],
  );
}

export async function getEligibleRosterCountsByPair(): Promise<
  Record<string, number>
> {
  const students = await prisma.student.findMany({
    where: { status: { in: ["ACTIVE", "TRIAL"] } },
    select: {
      locations: { select: { locationId: true } },
      disciplines: { select: { disciplineId: true } },
    },
  });
  const counts: Record<string, number> = {};
  for (const student of students) {
    for (const location of student.locations) {
      for (const discipline of student.disciplines) {
        const key = `${location.locationId}|${discipline.disciplineId}`;
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
  }
  return counts;
}

export async function getCourse(id: string) {
  return prisma.course.findUnique({
    where: { id },
    include: {
      location: true,
      discipline: true,
      trainer: true,
      trainingTimes: { orderBy: [{ weekday: "asc" }, { startTime: "asc" }] },
    },
  });
}

export async function createCourse(input: CourseFormInput): Promise<string> {
  const { trainingTimes, ...fields } = input;
  if (hasDuplicateTrainingTimeKey(trainingTimes)) {
    throw new Error(
      "A weekly slot with that day and start time already exists.",
    );
  }
  const course = await prisma.course.create({
    data: {
      ...fields,
      trainingTimes: {
        create: trainingTimes.map((slot) => ({
          weekday: slot.weekday,
          startTime: slot.startTime,
          endTime: slot.endTime,
          trialBookable: slot.trialBookable,
          capacity: slot.capacity,
        })),
      },
    },
    select: { id: true },
  });
  return course.id;
}

function trainingTimeKey(slot: { weekday: number; startTime: string }): string {
  return `${slot.weekday}|${slot.startTime}`;
}

export async function updateCourse(
  courseId: string,
  input: CourseFormInput,
): Promise<void> {
  const { trainingTimes, ...fields } = input;
  if (hasDuplicateTrainingTimeKey(trainingTimes)) {
    throw new Error(
      "A weekly slot with that day and start time already exists.",
    );
  }

  // Local calendar day (matching how ClassSession.date is generated).
  const now = new Date();
  const today = new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
  );

  await prisma.$transaction(async (tx) => {
    await tx.course.update({ where: { id: courseId }, data: fields });
    await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM class_sessions
      WHERE "courseId" = ${courseId} AND date >= ${today}
      FOR UPDATE
    `;

    const existingSlots = await tx.trainingTime.findMany({
      where: { courseId },
      select: {
        id: true,
        weekday: true,
        startTime: true,
        endTime: true,
        trialBookable: true,
        capacity: true,
      },
    });
    const existingByKey = new Map(
      existingSlots.map((slot) => [trainingTimeKey(slot), slot]),
    );
    const incomingKeys = new Set(trainingTimes.map(trainingTimeKey));

    const removedSlotIds = existingSlots
      .filter((slot) => !incomingKeys.has(trainingTimeKey(slot)))
      .map((slot) => slot.id);
    if (removedSlotIds.length > 0) {
      await tx.trainingTime.deleteMany({
        where: { id: { in: removedSlotIds } },
      });
    }

    for (const slot of trainingTimes) {
      const existing = existingByKey.get(trainingTimeKey(slot));
      if (existing) {
        if (
          existing.endTime !== slot.endTime ||
          existing.trialBookable !== slot.trialBookable ||
          existing.capacity !== slot.capacity
        ) {
          await tx.trainingTime.update({
            where: { id: existing.id },
            data: {
              endTime: slot.endTime,
              trialBookable: slot.trialBookable,
              capacity: slot.capacity,
            },
          });
        }
        continue;
      }
      await tx.trainingTime.create({
        data: {
          courseId,
          weekday: slot.weekday,
          startTime: slot.startTime,
          endTime: slot.endTime,
          trialBookable: slot.trialBookable,
          capacity: slot.capacity,
        },
      });
    }

    // Reconcile future sessions with the new slots. Sessions carrying state
    // (recorded attendance, notes, or a cancellation) are never removed or
    // moved. Pristine scheduled sessions whose slot still exists are updated
    // in place; those whose slot was removed are deleted so the schedule
    // reflects the edit once upcoming sessions regenerate.
    const incomingByKey = new Map(
      trainingTimes.map((slot) => [trainingTimeKey(slot), slot]),
    );
    const breaks = await tx.calendarBreak.findMany({
      where: {
        OR: [{ locationId: null }, { locationId: fields.locationId }],
      },
      select: { id: true, startDate: true, endDate: true },
    });
    const futureSessions = await tx.classSession.findMany({
      where: { courseId, date: { gte: today } },
      select: {
        id: true,
        date: true,
        startTime: true,
        endTime: true,
        locationId: true,
        status: true,
        notes: true,
        cancelledByBreakId: true,
        attendance: { select: { id: true }, take: 1 },
      },
    });
    for (const session of futureSessions) {
      const hasState =
        session.status !== "SCHEDULED" ||
        session.notes !== null ||
        session.cancelledByBreakId !== null ||
        session.attendance.length > 0;
      if (hasState) continue;

      const slot = incomingByKey.get(
        trainingTimeKey({
          weekday: session.date.getUTCDay(),
          startTime: session.startTime,
        }),
      );
      if (!slot) {
        await tx.classSession.delete({ where: { id: session.id } });
        continue;
      }
      const coveringBreak = breaks.find(
        (entry) =>
          session.date.getTime() >= entry.startDate.getTime() &&
          session.date.getTime() <= entry.endDate.getTime(),
      );
      if (coveringBreak) {
        await tx.classSession.update({
          where: { id: session.id },
          data: {
            endTime: slot.endTime,
            locationId: fields.locationId,
            status: "CANCELLED",
            cancelledAt: now,
            cancelledByBreakId: coveringBreak.id,
          },
        });
      } else if (
        session.endTime !== slot.endTime ||
        session.locationId !== fields.locationId
      ) {
        await tx.classSession.update({
          where: { id: session.id },
          data: {
            endTime: slot.endTime,
            locationId: fields.locationId,
          },
        });
      }
    }
  });
}

export async function deleteCourse(courseId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM courses WHERE id = ${courseId} FOR UPDATE
    `;
    if (locked.length === 0) throw new Error("Course not found.");
    await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM class_sessions WHERE "courseId" = ${courseId} FOR UPDATE
    `;
    const attendanceCount = await tx.attendance.count({
      where: { session: { courseId } },
    });
    if (attendanceCount > 0) {
      throw new Error(
        "This course has attendance history. Deactivate it instead of deleting.",
      );
    }
    await tx.course.delete({ where: { id: courseId } });
  });
}

// Courses a student could be backfilled against: every course at the
// student's locations (active first), used by the past-attendance sheet.
export async function listCoursesForStudent(
  studentId: string,
): Promise<
  { id: string; name: string; locationName: string; isActive: boolean }[]
> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { locations: { select: { locationId: true } } },
  });
  if (!student) return [];

  const locationIds = student.locations.map((link) => link.locationId);
  const courses = await prisma.course.findMany({
    where: { locationId: { in: locationIds } },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { location: { select: { name: true } } },
  });

  return courses.map((course) => ({
    id: course.id,
    name: course.name,
    locationName: course.location.name,
    isActive: course.isActive,
  }));
}

// Simple id/name options for import pickers.
export async function listCourseOptions(): Promise<
  { id: string; name: string; locationName: string }[]
> {
  const courses = await prisma.course.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      isActive: true,
      location: { select: { name: true } },
    },
  });
  return courses.map((course) => ({
    id: course.id,
    name: course.name,
    locationName: course.location.name,
  }));
}
