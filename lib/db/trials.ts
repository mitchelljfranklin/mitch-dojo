import type { Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import {
  TRAINED_STATUSES,
  type AttendanceStatusValue,
} from "@/lib/schemas/attendance";
import { localMonthStart } from "@/lib/calendar-date";

// Trial pipeline (Phase 9). TRIAL students move NEW → CONTACTED →
// FIRST_CLASS → CONVERTED/LOST. Conversion flips the student to ACTIVE and
// stamps convertedAt; losing marks them INACTIVE and closes the pipeline.

export type TrialStageValue =
  "NEW" | "CONTACTED" | "FIRST_CLASS" | "CONVERTED" | "LOST";

export const TRIAL_STAGE_TRANSITIONS: Record<string, TrialStageValue[]> = {
  NEW: ["CONTACTED", "FIRST_CLASS", "LOST"],
  CONTACTED: ["FIRST_CLASS", "NEW", "LOST"],
  FIRST_CLASS: ["CONVERTED", "CONTACTED", "LOST"],
  CONVERTED: [],
  LOST: ["CONTACTED"],
};

export function canTransition(from: string, to: string): boolean {
  return (
    TRIAL_STAGE_TRANSITIONS[from]?.includes(to as TrialStageValue) ?? false
  );
}

// Stages offered by the inline stage dropdown. Conversion and losing a trial
// have their own guarded workflows (Convert sheet and confirmation dialog), so
// those terminal outcomes are never direct dropdown options.
export function getDirectTrialStageTransitions(
  fromStage: string,
): TrialStageValue[] {
  return (TRIAL_STAGE_TRANSITIONS[fromStage] ?? []).filter(
    (stage) => stage !== "CONVERTED" && stage !== "LOST",
  );
}

function utcMidnightOf(date: Date): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

function dateOnlyUtcKey(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

// --------------- pipeline queries ---------------

export type TrialRow = {
  studentId: string;
  name: string;
  photoKey: string | null;
  stage: TrialStageValue;
  joinedAt: Date;
  daysInTrial: number;
  lastAttendedAt: Date | null;
  trialBookedFor: Date | null;
  email: string | null;
  phone: string | null;
  guardianName: string | null;
  guardianEmail: string | null;
  guardianPhone: string | null;
  locationNames: string[];
  disciplineNames: string[];
};

export function calculateTrialConversionRate(
  convertedCount: number,
  lostCount: number,
): number | null {
  const closedCount = convertedCount + lostCount;
  if (closedCount === 0) return null;
  return Math.round((convertedCount / closedCount) * 100);
}

export async function listTrials(now: Date = new Date()): Promise<{
  rows: TrialRow[];
  convertedThisMonth: number;
  lostCount: number;
  conversionRate: number | null;
}> {
  const today = utcMidnightOf(now);
  const monthStart = localMonthStart(now);

  const trials = await prisma.student.findMany({
    where: { trialStage: { not: null } },
    include: {
      locations: { include: { location: { select: { name: true } } } },
      disciplines: {
        include: { discipline: { select: { name: true } } },
      },
    },
    orderBy: { joinedAt: "asc" },
  });

  // Last trained session date per trial in ONE bounded query (avoids N+1
  // lookups); trials are short-lived so a 120-day window is generous.
  const trialIds = trials.map((trial) => trial.id);
  const windowStart = addDays(today, -120);
  const attendanceRows = trialIds.length
    ? await prisma.attendance.findMany({
        where: {
          studentId: { in: trialIds },
          status: {
            in: TRAINED_STATUSES as unknown as AttendanceStatusValue[],
          },
          session: { date: { gte: windowStart } },
        },
        select: { studentId: true, session: { select: { date: true } } },
        orderBy: { session: { date: "desc" } },
      })
    : [];
  const lastAttendedByStudent = new Map<string, Date>();
  for (const row of attendanceRows) {
    if (!lastAttendedByStudent.has(row.studentId)) {
      lastAttendedByStudent.set(row.studentId, row.session.date);
    }
  }

  const rows: TrialRow[] = [];
  for (const trial of trials) {
    rows.push({
      studentId: trial.id,
      name: `${trial.firstName} ${trial.lastName}`,
      photoKey: trial.photoKey,
      stage: trial.trialStage as TrialStageValue,
      joinedAt: trial.joinedAt,
      daysInTrial: Math.floor(
        (today.getTime() - utcMidnightOf(trial.joinedAt).getTime()) /
          86_400_000,
      ),
      lastAttendedAt: lastAttendedByStudent.get(trial.id) ?? null,
      trialBookedFor: trial.trialBookedFor,
      email: trial.email,
      phone: trial.phone,
      guardianName: trial.guardianName,
      guardianEmail: trial.guardianEmail,
      guardianPhone: trial.guardianPhone,
      locationNames: trial.locations.map((link) => link.location.name),
      disciplineNames: trial.disciplines.map((link) => link.discipline.name),
    });
  }

  const [convertedThisMonth, convertedCount, lostCount] = await Promise.all([
    prisma.student.count({
      where: { trialStage: "CONVERTED", convertedAt: { gte: monthStart } },
    }),
    prisma.student.count({ where: { trialStage: "CONVERTED" } }),
    prisma.student.count({ where: { trialStage: "LOST" } }),
  ]);

  return {
    rows,
    convertedThisMonth,
    lostCount,
    conversionRate: calculateTrialConversionRate(convertedCount, lostCount),
  };
}

// --------------- follow-up due ---------------

// Mirrors the default follow-up window in Communication settings
// (trialFollowUpDaysAfterJoin); the page passes the configured value.
export const TRIAL_FOLLOW_UP_DEFAULT_DAYS = 3;

export type TrialFollowUpDue = {
  trial: TrialRow;
  source: "attended" | "booked" | "joined";
  daysSince: number;
};

// FIRST_CLASS leads whose last sign of progress — most recent trained
// attendance, else the booked class date, else the join date — is at least
// `windowDays` old. Derived only from stored trial/attendance timestamps.
export function getFollowUpDueTrials(
  rows: TrialRow[],
  now: Date = new Date(),
  windowDays: number = TRIAL_FOLLOW_UP_DEFAULT_DAYS,
): TrialFollowUpDue[] {
  const today = utcMidnightOf(now);
  const due: TrialFollowUpDue[] = [];
  for (const trial of rows) {
    if (trial.stage !== "FIRST_CLASS") continue;
    const source: TrialFollowUpDue["source"] = trial.lastAttendedAt
      ? "attended"
      : trial.trialBookedFor
        ? "booked"
        : "joined";
    const referenceDay = trial.lastAttendedAt
      ? dateOnlyUtcKey(trial.lastAttendedAt)
      : trial.trialBookedFor
        ? dateOnlyUtcKey(trial.trialBookedFor)
        : utcMidnightOf(trial.joinedAt);
    const daysSince = Math.floor(
      (today.getTime() - referenceDay.getTime()) / 86_400_000,
    );
    if (daysSince >= windowDays) {
      due.push({ trial, source, daysSince });
    }
  }
  return due.sort((a, b) => b.daysSince - a.daysSince);
}

// --------------- stage transitions ---------------

export async function setTrialStage(
  studentId: string,
  stage: TrialStageValue,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const db = tx ?? prisma;
  const student = await db.student.findUnique({
    where: { id: studentId },
    select: { status: true, trialStage: true, firstName: true },
  });
  if (!student || !student.trialStage) {
    throw new Error("That student is not a managed trial.");
  }
  if (!canTransition(student.trialStage, stage)) {
    throw new Error(
      `Cannot move a trial from ${student.trialStage} to ${stage}.`,
    );
  }

  if (stage === "CONVERTED") {
    await db.student.update({
      where: { id: studentId },
      data: {
        status: "ACTIVE",
        trialStage: "CONVERTED",
        convertedAt: new Date(),
      },
    });
    return;
  }

  if (stage === "LOST") {
    await db.student.update({
      where: { id: studentId },
      data: { status: "INACTIVE", trialStage: "LOST" },
    });
    return;
  }

  await db.student.update({
    where: { id: studentId },
    data: { status: "TRIAL", trialStage: stage, convertedAt: null },
  });
}

// --------------- public booking ---------------

export type BookingInput = {
  // "child" bookings capture the guardian's contact: the entered email and
  // phone are stored on BOTH the child and the guardian fields, so reminders
  // and portal links (student → guardian fallback) reach the family either
  // way, and staff see the guardian on the record.
  bookingFor: "adult" | "child";
  firstName: string;
  lastName: string;
  guardianName: string | null;
  guardianRelationship: string | null;
  email: string | null;
  phone: string | null;
  locationId: string;
  disciplineId: string;
  sessionDate: string | null;
  sessionCourseName: string | null;
  sessionId?: string | null;
};

export type BookingResult =
  | {
      outcome: "created";
      studentId: string;
      sessionCourseName?: string | null;
      sessionDate?: string | null;
      sessionStartTime?: string | null;
    }
  | { outcome: "duplicate" }
  | { outcome: "full" };

// Creates a TRIAL student from a public website booking. The chosen class is
// recorded in the notes — the student joins the location + discipline rosters
// and appears on the session's sheet for marking on the day (no attendance
// row until they actually train).
export async function createTrialBooking(
  input: BookingInput,
): Promise<BookingResult> {
  const isChild = input.bookingFor === "child";
  const normalizedEmail = input.email?.trim().toLowerCase() || null;
  // Duplicate guard. Adult bookings match on the entered email (Student.email
  // is unique). Child bookings carry the GUARDIAN's email — that must never
  // block a sibling (a parent with two kids reuses one address), so the
  // guard matches the child's identity instead: same name booked twice with
  // the same guardian email is a rebooking of the same child.
  const existing = isChild
    ? normalizedEmail
      ? await prisma.student.findFirst({
          where: {
            firstName: { equals: input.firstName.trim(), mode: "insensitive" },
            lastName: { equals: input.lastName.trim(), mode: "insensitive" },
            guardianEmail: { equals: normalizedEmail, mode: "insensitive" },
          },
          select: { id: true },
        })
      : null
    : normalizedEmail
      ? await prisma.student.findFirst({
          where: {
            email: { equals: normalizedEmail, mode: "insensitive" },
          },
          select: { id: true },
        })
      : null;
  if (existing) {
    return { outcome: "duplicate" };
  }

  const location = await prisma.location.findFirst({
    where: { id: input.locationId, isActive: true },
    select: { name: true },
  });
  const discipline = await prisma.discipline.findFirst({
    where: { id: input.disciplineId, isActive: true },
    select: { name: true },
  });
  if (!location || !discipline) {
    throw new Error("That class is no longer available.");
  }

  // Mirror the manual student form: preselect the org's default country.
  const { getOrganizationSettings } = await import("@/lib/settings");
  const { defaultCountry } = await getOrganizationSettings();

  if (isChild && !input.guardianName && !input.email && !input.phone) {
    throw new Error("A child booking needs guardian contact details.");
  }

  const buildStudentData = (booking: {
    classNote: string;
    trialTrainingTimeId: string | null;
    trialBookedFor: Date | null;
  }) => ({
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    // Child mode: the entered contact is the GUARDIAN's — it lives only on
    // the guardian fields. Student.email is unique, and copying the
    // guardian's address onto every child would block a second sibling
    // booking. Reminders and portal links fall back to the guardian, so the
    // family stays reachable either way.
    email: isChild ? null : normalizedEmail,
    phone: isChild ? null : input.phone?.trim() || null,
    guardianName: isChild ? input.guardianName?.trim() || null : null,
    guardianRelationship: isChild
      ? input.guardianRelationship?.trim() || null
      : null,
    guardianEmail: isChild ? normalizedEmail : null,
    guardianPhone: isChild ? input.phone?.trim() || null : null,
    country: defaultCountry || null,
    status: "TRIAL" as const,
    trialStage: "NEW" as const,
    trialTrainingTimeId: booking.trialTrainingTimeId,
    trialBookedFor: booking.trialBookedFor,
    notes: isChild
      ? `${booking.classNote} Booked by the guardian.`
      : booking.classNote,
    locations: {
      create: { locationId: input.locationId, isPrimary: true },
    },
    disciplines: {
      create: { disciplineId: input.disciplineId },
    },
  });

  if (input.sessionId) {
    const sessionId = input.sessionId;
    return prisma.$transaction(
      async (tx) => {
        // Lock the session row so concurrent bookings for this date are
        // serialized before the capacity check + student insert.
        const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM class_sessions WHERE id = ${sessionId} FOR UPDATE
      `;
        if (locked.length === 0) {
          throw new Error("That class is no longer available.");
        }
        const now = new Date();
        const today = utcMidnightOf(now);
        const session = await tx.classSession.findUnique({
          where: { id: sessionId },
          select: {
            courseId: true,
            date: true,
            startTime: true,
            locationId: true,
            status: true,
            course: {
              select: { name: true, disciplineId: true, isActive: true },
            },
          },
        });
        if (
          !session ||
          session.status !== "SCHEDULED" ||
          session.locationId !== input.locationId ||
          session.course.disciplineId !== input.disciplineId ||
          !session.course.isActive ||
          session.date < today ||
          sessionStartsAt(session.date, session.startTime) <= now
        ) {
          throw new Error("That class is no longer available.");
        }
        const slot = await tx.trainingTime.findFirst({
          where: {
            courseId: session.courseId,
            weekday: session.date.getUTCDay(),
            startTime: session.startTime,
            trialBookable: true,
          },
          select: { id: true, capacity: true },
        });
        if (!slot) {
          throw new Error("That class is no longer available.");
        }
        const resolvedCourseName = session.course.name;
        const resolvedDate = session.date.toISOString().slice(0, 10);
        const resolvedStartTime = session.startTime;
        const classNote = `Booked via website for ${resolvedCourseName} on ${resolvedDate} at ${location.name}.`;
        if (slot.capacity !== null) {
          const booked = await tx.student.count({
            where: {
              status: "TRIAL",
              trialTrainingTimeId: slot.id,
              trialBookedFor: session.date,
            },
          });
          if (booked >= slot.capacity) {
            return { outcome: "full" as const };
          }
        }

        const student = await tx.student.create({
          data: buildStudentData({
            classNote,
            trialTrainingTimeId: slot.id,
            trialBookedFor: session.date,
          }),
          select: { id: true },
        });

        return {
          outcome: "created" as const,
          studentId: student.id,
          sessionCourseName: resolvedCourseName,
          sessionDate: resolvedDate,
          sessionStartTime: resolvedStartTime,
        };
      },
      { timeout: 10_000 },
    );
  }

  const student = await prisma.student.create({
    data: buildStudentData({
      classNote: `Booked via website (${discipline.name} at ${location.name}).`,
      trialTrainingTimeId: null,
      trialBookedFor: null,
    }),
    select: { id: true },
  });

  return {
    outcome: "created",
    studentId: student.id,
    sessionCourseName: null,
    sessionDate: null,
    sessionStartTime: null,
  };
}

// Count of NEW-stage trials — the badge on the sidebar Trials item, so a
// fresh public booking is visible from anywhere in the app.
export async function countNewTrials(): Promise<number> {
  return prisma.student.count({ where: { trialStage: "NEW" } });
}

// --------------- booking page data ---------------

export async function listBookableOptions() {
  const [locations, disciplines] = await Promise.all([
    prisma.location.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.discipline.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { locations, disciplines };
}

export type BookableSession = {
  id: string;
  trainingTimeId: string;
  courseName: string;
  date: string;
  startTime: string;
  endTime: string;
  locationId: string;
  locationName: string;
  disciplineId: string;
  trainerName: string | null;
  // Null when the weekly slot has no trial capacity limit.
  remainingSpots: number | null;
  // True when this session date is at capacity for trial bookings.
  full: boolean;
};

// Upcoming scheduled sessions across active courses — the slots a prospect
// can book. Bounded window keeps the public payload small. Sessions carry no
// FK to their generating TrainingTime, so bookable slots are matched by
// (courseId, weekday, startTime) — toggling a slot's trial-bookable flag
// therefore takes effect on the booking page immediately.
export async function listBookableSessions(
  now: Date = new Date(),
): Promise<BookableSession[]> {
  const today = utcMidnightOf(now);
  const horizon = new Date(today);
  horizon.setUTCDate(horizon.getUTCDate() + 14);

  const [bookableSlots, sessions, bookedCounts] = await Promise.all([
    prisma.trainingTime.findMany({
      where: { trialBookable: true, course: { isActive: true } },
      select: {
        id: true,
        courseId: true,
        weekday: true,
        startTime: true,
        capacity: true,
      },
    }),
    prisma.classSession.findMany({
      where: {
        status: "SCHEDULED",
        date: { gte: today, lte: horizon },
        // The session's own (denormalised) location must be active.
        location: { isActive: true },
        course: { isActive: true },
      },
      include: {
        course: {
          select: {
            name: true,
            disciplineId: true,
            trainer: { select: { name: true } },
          },
        },
        location: { select: { name: true } },
      },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
      take: 200,
    }),
    prisma.student.groupBy({
      by: ["trialTrainingTimeId", "trialBookedFor"],
      where: {
        status: "TRIAL",
        trialTrainingTimeId: { not: null },
        trialBookedFor: { not: null },
      },
      _count: { _all: true },
    }),
  ]);

  const bookedBySlotDate = new Map(
    bookedCounts.map((row) => [
      `${row.trialTrainingTimeId}|${row.trialBookedFor?.toISOString() ?? ""}`,
      row._count._all,
    ]),
  );
  const slotByKey = new Map(
    bookableSlots.map((slot) => [
      `${slot.courseId}|${slot.weekday}|${slot.startTime}`,
      slot,
    ]),
  );

  const result: BookableSession[] = [];
  for (const session of sessions) {
    const slot = slotByKey.get(
      `${session.courseId}|${session.date.getUTCDay()}|${session.startTime}`,
    );
    if (!slot) continue;
    // Don't offer classes that have already started today.
    if (sessionStartsAt(session.date, session.startTime) <= now) continue;
    const remainingSpots =
      slot.capacity === null
        ? null
        : Math.max(
            0,
            slot.capacity -
              (bookedBySlotDate.get(
                `${slot.id}|${session.date.toISOString()}`,
              ) ?? 0),
          );
    result.push({
      id: session.id,
      trainingTimeId: slot.id,
      courseName: session.course.name,
      date: session.date.toISOString().slice(0, 10),
      startTime: session.startTime,
      endTime: session.endTime,
      locationId: session.locationId,
      locationName: session.location.name,
      disciplineId: session.course.disciplineId,
      trainerName: session.course.trainer?.name ?? null,
      remainingSpots,
      full: remainingSpots !== null && remainingSpots <= 0,
    });
  }
  return result;
}

// Local wall-clock start of a session (session.date is UTC midnight of the
// local calendar day; startTime is a "HH:MM" string).
function sessionStartsAt(date: Date, startTime: string): Date {
  const [hours, minutes] = startTime.split(":").map(Number);
  return new Date(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    hours ?? 0,
    minutes ?? 0,
  );
}
