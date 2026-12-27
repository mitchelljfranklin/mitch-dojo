import { type Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { parsePageParam, parsePageSizeParam } from "@/lib/query-params";
import { getAttendanceCountsBySession } from "@/lib/db/attendance";

// Sessions are generated this many days ahead so attendance/check-in always
// has concrete rows to attach to, even before anyone opens the schedule.
const SESSION_GENERATION_DAYS_AHEAD = 14;

export type WeeklySlot = {
  weekday: number;
  startTime: string;
  endTime: string;
};

function utcMidnightOf(date: Date): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

// Generates ClassSession rows for all active courses covering
// [today, today + N days]. Idempotent: the (courseId, date, startTime)
// unique constraint plus skipDuplicates makes repeated calls safe.
export async function ensureUpcomingSessions(
  now: Date = new Date(),
): Promise<number> {
  const [courses, breaks] = await Promise.all([
    prisma.course.findMany({
      where: { isActive: true },
      include: { trainingTimes: true },
    }),
    prisma.calendarBreak.findMany({
      select: { locationId: true, startDate: true, endDate: true },
    }),
  ]);

  // A break cancels a location's classes (or every location's when
  // locationId is null) for its inclusive date window.
  const isClosed = (locationId: string, date: Date): boolean =>
    breaks.some(
      (entry) =>
        (entry.locationId === null || entry.locationId === locationId) &&
        date.getTime() >= entry.startDate.getTime() &&
        date.getTime() <= entry.endDate.getTime(),
    );

  const rows: {
    courseId: string;
    locationId: string;
    date: Date;
    startTime: string;
    endTime: string;
  }[] = [];

  for (
    let dayOffset = 0;
    dayOffset <= SESSION_GENERATION_DAYS_AHEAD;
    dayOffset++
  ) {
    const day = new Date(now);
    day.setDate(day.getDate() + dayOffset);
    const weekday = day.getDay();
    const date = new Date(
      Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()),
    );

    for (const course of courses) {
      for (const slot of course.trainingTimes) {
        if (slot.weekday !== weekday) continue;
        if (isClosed(course.locationId, date)) continue;
        rows.push({
          courseId: course.id,
          locationId: course.locationId,
          date,
          startTime: slot.startTime,
          endTime: slot.endTime,
        });
      }
    }
  }

  if (rows.length === 0) return 0;

  const existing = await prisma.classSession.findMany({
    where: {
      OR: rows.map((row) => ({
        courseId: row.courseId,
        date: row.date,
        startTime: row.startTime,
      })),
    },
    select: { courseId: true, date: true, startTime: true },
  });
  const existingKeys = new Set(
    existing.map(
      (row) => `${row.courseId}|${row.date.toISOString()}|${row.startTime}`,
    ),
  );

  const fresh = rows.filter(
    (row) =>
      !existingKeys.has(
        `${row.courseId}|${row.date.toISOString()}|${row.startTime}`,
      ),
  );
  if (fresh.length === 0) return 0;

  const result = await prisma.classSession.createMany({
    data: fresh,
    skipDuplicates: true,
  });
  return result.count;
}

// Finds or creates a ClassSession for a course on a given LOCAL calendar
// date — used for historical backfill and imports, where no generated
// session may exist for the date. Slot: the course's weekday training time
// (earliest start when several), else a default 18:00–19:00 slot.
export async function ensureHistoricalSession(
  courseId: string,
  date: Date,
): Promise<string> {
  const day = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const existing = await prisma.classSession.findFirst({
    where: { courseId, date: day },
    orderBy: { startTime: "asc" },
    select: { id: true },
  });
  if (existing) return existing.id;

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: { trainingTimes: true },
  });
  if (!course) throw new Error("Course not found.");

  const weekday = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getDay();
  const weekdaySlots = course.trainingTimes
    .filter((slot) => slot.weekday === weekday)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const slot = weekdaySlots[0] ?? null;

  const created = await prisma.classSession.create({
    data: {
      courseId,
      locationId: course.locationId,
      date: day,
      startTime: slot?.startTime ?? "18:00",
      endTime: slot?.endTime ?? "19:00",
    },
  });
  return created.id;
}

export type SessionFilters = {
  courseId?: string;
  courseNameContains?: string;
  locationId?: string;
  status?: string;
  needsMarking?: boolean;
  fromDate?: Date;
  toDate?: Date;
  page?: number;
  pageSize?: number;
};

export type SessionListItem = {
  id: string;
  courseId: string;
  courseName: string;
  disciplineName: string;
  locationName: string;
  trainerName: string | null;
  date: Date;
  startTime: string;
  endTime: string;
  status: string;
  marked: number;
  trained: number;
  eligible: number;
  cancelledByBreakId: string | null;
  cancelledByBreakName: string | null;
};

export async function listSessions(
  filters?: SessionFilters,
): Promise<{ sessions: SessionListItem[]; totalCount: number }> {
  const where: Prisma.ClassSessionWhereInput = {};

  if (filters?.courseId) where.courseId = filters.courseId;
  // "All" sentinels from the filter UI never reach the query — only a real
  // id/status does, otherwise the filter is dropped entirely.
  if (filters?.locationId && filters.locationId !== "ALL") {
    where.locationId = filters.locationId;
  }
  if (filters?.status && filters.status !== "ALL") {
    const status = filters.status;
    if (status === "SCHEDULED" || status === "CANCELLED") {
      where.status = status;
    }
  }
  if (filters?.needsMarking) {
    if (!where.status) where.status = "SCHEDULED";
    where.attendance = { none: {} };
  }
  const courseName = filters?.courseNameContains?.trim().toLowerCase();
  if (courseName) {
    where.course = { name: { contains: courseName, mode: "insensitive" } };
  }
  const fromInput = filters?.fromDate;
  const toInput = filters?.toDate;
  const validFrom =
    fromInput && Number.isFinite(fromInput.getTime()) ? fromInput : undefined;
  const validTo =
    toInput && Number.isFinite(toInput.getTime()) ? toInput : undefined;
  if (validFrom || validTo) {
    where.date = {};
    if (validFrom) {
      where.date.gte = validFrom;
    }
    if (validTo) {
      const end = new Date(validTo);
      end.setUTCDate(end.getUTCDate() + 1);
      where.date.lt = end;
    }
  }

  const page = parsePageParam(filters?.page);
  const pageSize = parsePageSizeParam(filters?.pageSize, 50);

  const [rows, counted] = await Promise.all([
    prisma.classSession.findMany({
      where,
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
      take: pageSize,
      skip: (page - 1) * pageSize,
      include: {
        course: {
          include: {
            discipline: { select: { name: true } },
            trainer: { select: { name: true } },
          },
        },
        location: { select: { name: true } },
        cancelledByBreak: { select: { id: true, name: true } },
      },
    }),
    prisma.classSession.count({ where }),
  ]);

  // Marked/trained counts per listed row (existing shared aggregation).
  const counts = await getAttendanceCountsBySession(rows.map((row) => row.id));

  // Eligible roster size per (location, discipline) pair — the same population
  // the attendance sheet lists, batched so a page of sessions is two queries.
  const pairKeys = new Set(
    rows.map((row) => `${row.locationId}|${row.course.disciplineId}`),
  );
  const eligibleCounts = new Map<string, number>();
  if (pairKeys.size > 0) {
    const locationIds = [...new Set(rows.map((row) => row.locationId))];
    const disciplineIds = [
      ...new Set(rows.map((row) => row.course.disciplineId)),
    ];
    const students = await prisma.student.findMany({
      where: {
        status: { in: ["ACTIVE", "TRIAL"] },
        locations: { some: { locationId: { in: locationIds } } },
        disciplines: { some: { disciplineId: { in: disciplineIds } } },
      },
      select: {
        locations: { select: { locationId: true } },
        disciplines: { select: { disciplineId: true } },
      },
    });
    for (const student of students) {
      for (const location of student.locations) {
        for (const discipline of student.disciplines) {
          const key = `${location.locationId}|${discipline.disciplineId}`;
          if (pairKeys.has(key)) {
            eligibleCounts.set(key, (eligibleCounts.get(key) ?? 0) + 1);
          }
        }
      }
    }
  }

  const items = rows.map((session) => ({
    id: session.id,
    courseId: session.course.id,
    courseName: session.course.name,
    disciplineName: session.course.discipline.name,
    locationName: session.location.name,
    trainerName: session.course.trainer?.name ?? null,
    date: session.date,
    startTime: session.startTime,
    endTime: session.endTime,
    status: session.status,
    marked: counts.get(session.id)?.total ?? 0,
    trained: counts.get(session.id)?.trained ?? 0,
    eligible:
      eligibleCounts.get(
        `${session.locationId}|${session.course.disciplineId}`,
      ) ?? 0,
    cancelledByBreakId: session.cancelledByBreak?.id ?? null,
    cancelledByBreakName: session.cancelledByBreak?.name ?? null,
  }));

  return { sessions: items, totalCount: counted };
}

export async function setSessionStatus(
  sessionId: string,
  status: "SCHEDULED" | "CANCELLED",
): Promise<void> {
  await prisma.classSession.update({
    where: { id: sessionId },
    data: {
      status,
      cancelledAt: status === "CANCELLED" ? new Date() : null,
      // A manual change overrides the break that cancelled this session, so a
      // later break edit or delete cannot flip it back.
      cancelledByBreakId: null,
    },
  });
}

export type WeeklyScheduleSlot = {
  id: string;
  weekday: number;
  startTime: string;
  endTime: string;
  courseId: string;
  courseName: string;
  disciplineId: string;
  disciplineName: string;
  locationId: string;
  locationName: string;
  trainerId: string | null;
  trainerName: string | null;
  trialBookable: boolean;
  capacity: number | null;
  isActive: boolean;
};

export type WeeklyScheduleFilters = {
  locationId?: string;
  trainerId?: string;
  disciplineId?: string;
};

// The full weekly timetable across all courses, for the schedule view.
export async function getWeeklySchedule(
  filters: WeeklyScheduleFilters = {},
): Promise<WeeklyScheduleSlot[]> {
  const courses = await prisma.course.findMany({
    where: {
      ...(filters.locationId ? { locationId: filters.locationId } : {}),
      ...(filters.trainerId ? { trainerId: filters.trainerId } : {}),
      ...(filters.disciplineId ? { disciplineId: filters.disciplineId } : {}),
    },
    include: {
      discipline: { select: { id: true, name: true } },
      location: { select: { id: true, name: true } },
      trainer: { select: { id: true, name: true } },
      trainingTimes: true,
    },
  });

  const slots: WeeklyScheduleSlot[] = [];
  for (const course of courses) {
    for (const slot of course.trainingTimes) {
      slots.push({
        id: slot.id,
        weekday: slot.weekday,
        startTime: slot.startTime,
        endTime: slot.endTime,
        courseId: course.id,
        courseName: course.name,
        disciplineId: course.discipline.id,
        disciplineName: course.discipline.name,
        locationId: course.location.id,
        locationName: course.location.name,
        trainerId: course.trainer?.id ?? null,
        trainerName: course.trainer?.name ?? null,
        trialBookable: slot.trialBookable,
        capacity: slot.capacity,
        isActive: course.isActive,
      });
    }
  }
  return slots;
}

export type ScheduleFilterOptions = {
  locations: { id: string; name: string }[];
  trainers: { id: string; name: string }[];
  disciplines: { id: string; name: string }[];
};

export async function getScheduleFilterOptions(): Promise<ScheduleFilterOptions> {
  const [locations, trainers, disciplines] = await Promise.all([
    prisma.location.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.trainer.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.discipline.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { locations, trainers, disciplines };
}

export type WeeklyCancelledSession = {
  id: string;
  courseId: string;
  courseName: string;
  disciplineName: string;
  locationId: string;
  locationName: string;
  trainerName: string | null;
  date: Date;
  startTime: string;
  endTime: string;
  cancelledByBreakName: string | null;
};

export async function listWeekCancelledSessions(
  weekStart: Date,
): Promise<WeeklyCancelledSession[]> {
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
  const sessions = await prisma.classSession.findMany({
    where: {
      status: "CANCELLED",
      date: { gte: weekStart, lt: weekEnd },
    },
    include: {
      course: {
        include: {
          discipline: { select: { name: true } },
          trainer: { select: { name: true } },
        },
      },
      location: { select: { id: true, name: true } },
      cancelledByBreak: { select: { name: true } },
    },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });
  return sessions.map((session) => ({
    id: session.id,
    courseId: session.courseId,
    courseName: session.course.name,
    disciplineName: session.course.discipline.name,
    locationId: session.locationId,
    locationName: session.location.name,
    trainerName: session.course.trainer?.name ?? null,
    date: session.date,
    startTime: session.startTime,
    endTime: session.endTime,
    cancelledByBreakName: session.cancelledByBreak?.name ?? null,
  }));
}
