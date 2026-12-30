import { prisma } from "@/lib/prisma";
import {
  calendarDateUtcStart,
  localCalendarDateIso,
} from "@/lib/calendar-date";

// Learner schedule derivation (Phase 3). There is no per-course enrollment:
// a learner follows every active course in the disciplines they train at the
// locations they attend. Adding a discipline or location is how a learner
// "joins" a class. A future StudentCourse feature can tighten this.

const DEFAULT_UPCOMING_DAYS = 14;
const DEFAULT_UPCOMING_LIMIT = 50;

export type LearnerWeeklySlot = {
  id: string;
  weekday: number;
  startTime: string;
  endTime: string;
  courseId: string;
  courseName: string;
  disciplineName: string;
  locationName: string;
  trainerName: string | null;
};

export type LearnerUpcomingSession = {
  id: string;
  courseId: string;
  courseName: string;
  locationName: string;
  date: Date;
  startTime: string;
  endTime: string;
  trainerName: string | null;
  status: "SCHEDULED" | "CANCELLED";
};

export type LearnerSchedule = {
  weekly: LearnerWeeklySlot[];
  upcoming: LearnerUpcomingSession[];
  hasClassScope: boolean;
};

type LearnerScope = {
  locationIds: string[];
  disciplineIds: string[];
};

async function getLearnerScope(
  studentId: string,
): Promise<LearnerScope | null> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      locations: { select: { locationId: true } },
      disciplines: { select: { disciplineId: true } },
    },
  });
  if (!student) return null;
  return {
    locationIds: student.locations.map((link) => link.locationId),
    disciplineIds: student.disciplines.map((link) => link.disciplineId),
  };
}

function hasScope(scope: LearnerScope | null): scope is LearnerScope {
  return Boolean(
    scope && scope.locationIds.length > 0 && scope.disciplineIds.length > 0,
  );
}

// Weekly timetable: the recurring training slots of the matching courses.
async function loadWeeklySlots(
  scope: LearnerScope,
): Promise<LearnerWeeklySlot[]> {
  const courses = await prisma.course.findMany({
    where: {
      isActive: true,
      locationId: { in: scope.locationIds },
      disciplineId: { in: scope.disciplineIds },
    },
    select: {
      id: true,
      name: true,
      discipline: { select: { name: true } },
      location: { select: { name: true } },
      trainer: { select: { name: true } },
      trainingTimes: {
        select: { id: true, weekday: true, startTime: true, endTime: true },
      },
    },
  });

  const slots: LearnerWeeklySlot[] = [];
  for (const course of courses) {
    for (const slot of course.trainingTimes) {
      slots.push({
        id: slot.id,
        weekday: slot.weekday,
        startTime: slot.startTime,
        endTime: slot.endTime,
        courseId: course.id,
        courseName: course.name,
        disciplineName: course.discipline.name,
        locationName: course.location.name,
        trainerName: course.trainer?.name ?? null,
      });
    }
  }

  return slots.sort(
    (a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime),
  );
}

// Upcoming generated sessions for the same audience rule. Session dates are
// stored as UTC midnight, so the horizon is calculated in UTC as the member
// portal already does.
async function loadUpcomingSessions(
  scope: LearnerScope,
  options: {
    days?: number;
    limit?: number;
    now?: Date;
    includeCancelled?: boolean;
  },
): Promise<LearnerUpcomingSession[]> {
  const days = options.days ?? DEFAULT_UPCOMING_DAYS;
  const limit = options.limit ?? DEFAULT_UPCOMING_LIMIT;

  const now = options.now ?? new Date();
  const today = calendarDateUtcStart(localCalendarDateIso(now));
  const horizon = new Date(today);
  horizon.setUTCDate(horizon.getUTCDate() + days);
  const nowTime = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;

  const sessions = await prisma.classSession.findMany({
    where: {
      status: options.includeCancelled
        ? { in: ["SCHEDULED", "CANCELLED"] }
        : "SCHEDULED",
      date: { gte: today, lte: horizon },
      OR: [
        { date: { gt: today } },
        { date: today, startTime: { gt: nowTime } },
      ],
      locationId: { in: scope.locationIds },
      course: {
        isActive: true,
        disciplineId: { in: scope.disciplineIds },
      },
    },
    select: {
      id: true,
      date: true,
      startTime: true,
      endTime: true,
      status: true,
      course: {
        select: {
          id: true,
          name: true,
          trainer: { select: { name: true } },
        },
      },
      location: { select: { name: true } },
    },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
    take: limit,
  });

  return sessions.map((session) => ({
    id: session.id,
    courseId: session.course.id,
    courseName: session.course.name,
    locationName: session.location.name,
    date: session.date,
    startTime: session.startTime,
    endTime: session.endTime,
    trainerName: session.course.trainer?.name ?? null,
    status: session.status,
  }));
}

export async function getLearnerWeeklySchedule(
  studentId: string,
): Promise<LearnerWeeklySlot[]> {
  const scope = await getLearnerScope(studentId);
  if (!hasScope(scope)) return [];
  return loadWeeklySlots(scope);
}

export async function getLearnerUpcomingSessions(
  studentId: string,
  options: {
    days?: number;
    limit?: number;
    now?: Date;
    includeCancelled?: boolean;
  } = {},
): Promise<LearnerUpcomingSession[]> {
  const scope = await getLearnerScope(studentId);
  if (!hasScope(scope)) return [];
  return loadUpcomingSessions(scope, options);
}

export async function getLearnerSchedule(
  studentId: string,
  options: { days?: number; now?: Date; includeCancelled?: boolean } = {},
): Promise<LearnerSchedule> {
  const scope = await getLearnerScope(studentId);
  if (!hasScope(scope)) {
    return { weekly: [], upcoming: [], hasClassScope: false };
  }

  const [weekly, upcoming] = await Promise.all([
    loadWeeklySlots(scope),
    loadUpcomingSessions(scope, options),
  ]);
  return { weekly, upcoming, hasClassScope: true };
}

export type LearnerScheduleContext = {
  studentName: string;
  disciplineNames: string[];
  locationNames: string[];
};

// The active student's name plus linked discipline and dojo names, shown as
// the visible context label above the learner timetable.
export async function getLearnerScheduleContext(
  studentId: string,
): Promise<LearnerScheduleContext | null> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      firstName: true,
      lastName: true,
      disciplines: {
        orderBy: { discipline: { name: "asc" } },
        select: { discipline: { select: { name: true } } },
      },
      locations: {
        orderBy: { location: { name: "asc" } },
        select: { location: { select: { name: true } } },
      },
    },
  });
  if (!student) return null;
  return {
    studentName: `${student.firstName} ${student.lastName}`,
    disciplineNames: student.disciplines.map((link) => link.discipline.name),
    locationNames: student.locations.map((link) => link.location.name),
  };
}
