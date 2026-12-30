import { Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { getDisciplineProgress, recordPromotion } from "@/lib/db/belts";
import { sendEmail } from "@/lib/email/mailer";
import { getOrganizationSettings } from "@/lib/settings";
import { formatDateUtc } from "@/lib/utils";

// A grading day: the eligible students are snapshotted at creation with their
// next belt as the target, then outcomes are recorded (which award the belt).

export type EligibleGradingCandidate = {
  studentId: string;
  name: string;
  currentBeltName: string | null;
  nextBeltName: string;
  trainingsTotal: number;
  requiredTrainings: number | null;
};

// The exact snapshot createGradingEvent will invite (eligible students with a
// next belt target in this discipline).
export async function listEligibleGradingCandidates(
  disciplineId: string,
): Promise<EligibleGradingCandidate[]> {
  const { rows } = await getDisciplineProgress(disciplineId);
  return rows
    .filter((row) => row.isEligible && row.nextBeltName)
    .map((row) => ({
      studentId: row.studentId,
      name: row.name,
      currentBeltName: row.currentBeltName,
      nextBeltName: row.nextBeltName!,
      trainingsTotal: row.trainingsTotal,
      requiredTrainings: row.requiredTrainings,
    }));
}

export async function createGradingEvent(input: {
  disciplineId: string;
  name: string;
  date: Date;
  time?: string | null;
  locationId: string | null;
  notes: string | null;
  createdById: string | null;
}): Promise<{ id: string; studentCount: number }> {
  const { rows, belts } = await getDisciplineProgress(input.disciplineId);
  const eligible = rows.filter((row) => row.isEligible && row.nextBeltName);

  const event = await prisma.gradingEvent.create({
    data: {
      disciplineId: input.disciplineId,
      name: input.name,
      date: input.date,
      time: input.time ?? null,
      locationId: input.locationId,
      notes: input.notes,
      createdById: input.createdById,
      students: {
        create: eligible.map((row) => ({
          studentId: row.studentId,
          targetBeltRangeEntryId:
            belts.find((belt) => belt.name === row.nextBeltName)?.id ?? null,
        })),
      },
    },
    select: { id: true },
  });

  return { id: event.id, studentCount: eligible.length };
}

export type GradingEventListRow = {
  id: string;
  disciplineId: string;
  disciplineName: string;
  name: string;
  date: Date;
  status: string;
  locationName: string | null;
  studentCount: number;
  promotedCount: number;
  absentCount: number;
  pendingCount: number;
};

export async function listGradingEvents(
  disciplineId: string,
): Promise<GradingEventListRow[]> {
  const events = await prisma.gradingEvent.findMany({
    where: { disciplineId },
    orderBy: { date: "desc" },
    include: {
      discipline: { select: { name: true } },
      location: { select: { name: true } },
      students: { select: { outcome: true } },
    },
  });

  return events.map((event) => {
    const promotedCount = event.students.filter(
      (student) => student.outcome === "PROMOTED",
    ).length;
    const absentCount = event.students.filter(
      (student) => student.outcome === "ABSENT",
    ).length;
    return {
      id: event.id,
      disciplineId: event.disciplineId,
      disciplineName: event.discipline.name,
      name: event.name,
      date: event.date,
      status: event.status,
      locationName: event.location?.name ?? null,
      studentCount: event.students.length,
      promotedCount,
      absentCount,
      pendingCount: event.students.length - promotedCount - absentCount,
    };
  });
}

export async function listUpcomingGradingEvents(
  limit = 3,
  now: Date = new Date(),
): Promise<GradingEventListRow[]> {
  const today = new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
  );
  const events = await prisma.gradingEvent.findMany({
    where: { status: "OPEN", date: { gte: today } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    take: limit,
    include: {
      discipline: { select: { name: true } },
      location: { select: { name: true } },
      students: { select: { outcome: true } },
    },
  });

  return events.map((event) => {
    const promotedCount = event.students.filter(
      (student) => student.outcome === "PROMOTED",
    ).length;
    const absentCount = event.students.filter(
      (student) => student.outcome === "ABSENT",
    ).length;
    return {
      id: event.id,
      disciplineId: event.disciplineId,
      disciplineName: event.discipline.name,
      name: event.name,
      date: event.date,
      status: event.status,
      locationName: event.location?.name ?? null,
      studentCount: event.students.length,
      promotedCount,
      absentCount,
      pendingCount: event.students.length - promotedCount - absentCount,
    };
  });
}

export async function getGradingEvent(eventId: string) {
  return prisma.gradingEvent.findUnique({
    where: { id: eventId },
    include: {
      discipline: { select: { id: true, name: true } },
      location: { select: { name: true } },
      createdBy: { select: { name: true } },
      students: {
        orderBy: [
          { student: { lastName: "asc" } },
          { student: { firstName: "asc" } },
        ],
        include: {
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              guardianEmail: true,
              email: true,
            },
          },
          targetBeltRangeEntry: { select: { name: true, colorHex: true } },
        },
      },
    },
  });
}

export type AddGradingCandidateResult =
  | { status: "added"; eventName: string }
  | { status: "not_found" }
  | { status: "not_open" }
  | { status: "already_added" }
  | { status: "not_eligible" }
  | { status: "no_target" };

// Manual add-to-grading rule: the event must be OPEN, the student must be
// currently eligible for their next belt in that event's discipline (the same
// cumulative-attendance rule the progress table shows), and the student must
// not already be on the event.
export async function addStudentToGradingEvent(
  eventId: string,
  studentId: string,
): Promise<AddGradingCandidateResult> {
  const event = await prisma.gradingEvent.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      name: true,
      status: true,
      disciplineId: true,
      students: {
        where: { studentId },
        select: { id: true },
      },
    },
  });
  if (!event) return { status: "not_found" };
  if (event.status !== "OPEN") return { status: "not_open" };
  if (event.students.length > 0) return { status: "already_added" };

  const { rows, belts } = await getDisciplineProgress(event.disciplineId);
  const row = rows.find((entry) => entry.studentId === studentId);
  if (!row || !row.isEligible || !row.nextBeltName) {
    return { status: "not_eligible" };
  }
  const targetBelt = belts.find((belt) => belt.name === row.nextBeltName);
  if (!targetBelt) return { status: "no_target" };

  class CandidateAddConflict extends Error {
    constructor(readonly status: "not_found" | "not_open" | "already_added") {
      super(status);
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "grading_events" WHERE "id" = ${eventId} FOR UPDATE`;
      const current = await tx.gradingEvent.findUnique({
        where: { id: eventId },
        select: { status: true },
      });
      if (!current) throw new CandidateAddConflict("not_found");
      if (current.status !== "OPEN") throw new CandidateAddConflict("not_open");
      const existing = await tx.gradingEventStudent.findUnique({
        where: { eventId_studentId: { eventId, studentId } },
        select: { id: true },
      });
      if (existing) throw new CandidateAddConflict("already_added");
      await tx.gradingEventStudent.create({
        data: {
          eventId,
          studentId,
          targetBeltRangeEntryId: targetBelt.id,
        },
      });
    });
  } catch (error: unknown) {
    if (error instanceof CandidateAddConflict) {
      return { status: error.status };
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { status: "already_added" };
    }
    throw error;
  }
  return { status: "added", eventName: event.name };
}

export async function setGradingOutcome(
  eventId: string,
  studentId: string,
  outcome: "PENDING" | "PROMOTED" | "ABSENT",
  actorId: string | null,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // Lock the event row so outcomes, closing, and bulk-absent operations on
    // this grading serialise against each other.
    await tx.$queryRaw`SELECT "id" FROM "grading_events" WHERE "id" = ${eventId} FOR UPDATE`;
    const event = await tx.gradingEvent.findUnique({
      where: { id: eventId },
      select: { date: true, name: true, status: true },
    });
    if (!event) throw new Error("Grading event not found.");
    if (event.status !== "OPEN") {
      throw new Error("This grading event is closed.");
    }
    const row = await tx.gradingEventStudent.findUnique({
      where: { eventId_studentId: { eventId, studentId } },
      select: { outcome: true, targetBeltRangeEntryId: true },
    });
    if (!row) throw new Error("That student is not on this grading event.");
    if (row.outcome === "PROMOTED" && outcome !== "PROMOTED") {
      throw new Error("A promoted outcome cannot be changed.");
    }

    // Atomically claim the promotion before awarding the belt; both happen in
    // this transaction, so a retry/race cannot double-award or leave the
    // outcome and belt history out of step.
    if (outcome === "PROMOTED" && row.outcome !== "PROMOTED") {
      if (!row.targetBeltRangeEntryId) {
        throw new Error("This student has no target belt on the event.");
      }
      const claimed = await tx.gradingEventStudent.updateMany({
        where: { eventId, studentId, outcome: { not: "PROMOTED" } },
        data: { outcome: "PROMOTED" },
      });
      if (claimed.count === 0) return;
      await recordPromotion(
        {
          studentId,
          beltRangeEntryId: row.targetBeltRangeEntryId,
          awardedAt: event.date,
          notes: `Grading event: ${event.name}`,
          awardedById: actorId,
        },
        tx,
      );
      return;
    }

    if (row.outcome !== outcome) {
      await tx.gradingEventStudent.update({
        where: { eventId_studentId: { eventId, studentId } },
        data: { outcome },
      });
    }
  });
}

export async function closeGradingEvent(eventId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "grading_events" WHERE "id" = ${eventId} FOR UPDATE`;
    const event = await tx.gradingEvent.findUnique({
      where: { id: eventId },
      select: { status: true },
    });
    if (!event) throw new Error("Grading event not found.");
    if (event.status !== "OPEN") return;
    const pending = await tx.gradingEventStudent.count({
      where: { eventId, outcome: "PENDING" },
    });
    if (pending > 0) {
      throw new Error(
        "Cannot close a grading event while candidates are pending.",
      );
    }
    const updated = await tx.gradingEvent.updateMany({
      where: { id: eventId, status: "OPEN" },
      data: { status: "CLOSED" },
    });
    if (updated.count === 0) {
      throw new Error("This grading event is closed.");
    }
  });
}

export async function markGradingStudentsAbsent(
  eventId: string,
  studentIds: string[],
): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "grading_events" WHERE "id" = ${eventId} FOR UPDATE`;
    const event = await tx.gradingEvent.findUnique({
      where: { id: eventId },
      select: { status: true },
    });
    if (!event) throw new Error("Grading event not found.");
    if (event.status !== "OPEN") {
      throw new Error("This grading event is closed.");
    }
    const result = await tx.gradingEventStudent.updateMany({
      where: {
        eventId,
        studentId: { in: studentIds },
        outcome: "PENDING",
      },
      data: { outcome: "ABSENT" },
    });
    return result.count;
  });
}

export type GradingInviteLog = {
  id: string;
  studentId: string;
  status: string;
  errorMessage: string | null;
  sentAt: Date;
  sentTo: string;
};

export async function getGradingEventInvites(
  eventId: string,
): Promise<GradingInviteLog[]> {
  const prefix = `grading-invite:${eventId}:`;
  const logs = await prisma.notificationLog.findMany({
    where: { assessmentId: { startsWith: prefix } },
    orderBy: { sentAt: "desc" },
    select: {
      id: true,
      assessmentId: true,
      status: true,
      errorMessage: true,
      sentAt: true,
      sentTo: true,
    },
  });
  const seen = new Set<string>();
  const rows: GradingInviteLog[] = [];
  for (const log of logs) {
    if (!log.assessmentId) continue;
    const studentId = log.assessmentId.slice(prefix.length);
    if (!studentId || seen.has(studentId)) continue;
    seen.add(studentId);
    rows.push({
      id: log.id,
      studentId,
      status: log.status,
      errorMessage: log.errorMessage,
      sentAt: log.sentAt,
      sentTo: log.sentTo,
    });
  }
  return rows;
}

export type GradingCandidateReadiness = {
  currentBeltName: string | null;
  currentBeltColor: string | null;
  trainingsTotal: number;
  requiredTrainings: number | null;
  nextBeltName: string | null;
  isEligible: boolean;
  trainingsCredit: number;
};

export type GradingEventTarget = {
  name: string | null;
  requiredTrainings: number | null;
};

export async function getGradingEventReadiness(
  disciplineIdOrEventId: string,
  studentIds?: string[],
  eventTargets?: Map<string, GradingEventTarget>,
): Promise<Map<string, GradingCandidateReadiness>> {
  let disciplineId = disciplineIdOrEventId;
  let ids = studentIds;
  let targets = eventTargets;

  if (!ids) {
    const event = await prisma.gradingEvent.findUnique({
      where: { id: disciplineIdOrEventId },
      select: {
        disciplineId: true,
        students: {
          select: {
            studentId: true,
            targetBeltRangeEntry: {
              select: { name: true, requiredTrainings: true },
            },
          },
        },
      },
    });
    if (!event) return new Map();
    disciplineId = event.disciplineId;
    ids = event.students.map((row) => row.studentId);
    targets = new Map(
      event.students.map((row) => [
        row.studentId,
        {
          name: row.targetBeltRangeEntry?.name ?? null,
          requiredTrainings:
            row.targetBeltRangeEntry?.requiredTrainings ?? null,
        },
      ]),
    );
  }

  const [{ rows }, credits] = await Promise.all([
    getDisciplineProgress(disciplineId),
    prisma.studentDiscipline.findMany({
      where: {
        disciplineId,
        studentId: { in: ids },
      },
      select: { studentId: true, trainingsCredit: true },
    }),
  ]);
  const creditByStudent = new Map(
    credits.map((row) => [row.studentId, row.trainingsCredit]),
  );
  const result = new Map<string, GradingCandidateReadiness>();
  for (const row of rows) {
    if (!ids.includes(row.studentId)) continue;
    const target = targets?.get(row.studentId);
    const requiredTrainings = target
      ? target.requiredTrainings
      : row.requiredTrainings;
    result.set(row.studentId, {
      currentBeltName: row.currentBeltName,
      currentBeltColor: row.currentBeltColor,
      trainingsTotal: row.trainingsTotal,
      requiredTrainings,
      nextBeltName: target?.name ?? row.nextBeltName,
      isEligible:
        requiredTrainings !== null && row.trainingsTotal >= requiredTrainings,
      trainingsCredit: creditByStudent.get(row.studentId) ?? 0,
    });
  }
  return result;
}

export async function resendGradingInvite(input: {
  eventId: string;
  studentId: string;
  logId: string;
  sentById: string | null;
}): Promise<{ ok: boolean }> {
  const event = await prisma.gradingEvent.findUnique({
    where: { id: input.eventId },
    include: {
      discipline: { select: { name: true } },
      students: {
        where: { studentId: input.studentId },
        include: {
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              guardianEmail: true,
            },
          },
        },
      },
    },
  });
  if (!event || event.status !== "OPEN") return { ok: false };
  const row = event.students[0];
  if (!row || row.outcome !== "PENDING") return { ok: false };
  const recipient =
    row.student.email?.trim() || row.student.guardianEmail?.trim();
  if (!recipient) return { ok: false };

  const { name: appName, defaultLocale } = await getOrganizationSettings();
  const eventDate = formatDateUtc(event.date, defaultLocale);
  const result = await sendEmail(
    recipient,
    "gradingInvite",
    {
      appName,
      studentName: `${row.student.firstName} ${row.student.lastName}`,
      disciplineName: event.discipline.name,
      eventName: event.name,
      eventDate,
    },
    {
      assessmentId: `grading-invite:${input.eventId}:${input.studentId}`,
      sentById: input.sentById ?? undefined,
      updateLogId: input.logId,
    },
  );
  return { ok: result.ok };
}

// Emails the guardians of every still-pending invitee. Deduped honestly: a
// student is invited once (an existing log row — including a failed send —
// blocks a repeat blast; failed rows can be retried explicitly).
export async function sendGradingInvites(eventId: string): Promise<number> {
  const event = await prisma.gradingEvent.findUnique({
    where: { id: eventId },
    include: {
      discipline: { select: { name: true } },
      students: {
        where: { outcome: "PENDING" },
        include: {
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              guardianEmail: true,
            },
          },
        },
      },
    },
  });
  if (!event) throw new Error("Grading event not found.");
  if (event.status !== "OPEN") {
    throw new Error("This grading event is closed.");
  }

  const { name: appName, defaultLocale } = await getOrganizationSettings();
  const eventDate = formatDateUtc(event.date, defaultLocale);
  const keys = event.students.map(
    (row) => `grading-invite:${eventId}:${row.student.id}`,
  );
  const existing =
    keys.length > 0
      ? await prisma.notificationLog.findMany({
          where: { assessmentId: { in: keys } },
          select: { assessmentId: true },
        })
      : [];
  const existingKeys = new Set(
    existing
      .map((log) => log.assessmentId)
      .filter((key): key is string => key !== null),
  );
  let sent = 0;

  for (const row of event.students) {
    const dedupKey = `grading-invite:${eventId}:${row.student.id}`;
    if (existingKeys.has(dedupKey)) continue;
    const recipient =
      row.student.email?.trim() || row.student.guardianEmail?.trim();
    if (!recipient) continue;
    const result = await sendEmail(
      recipient,
      "gradingInvite",
      {
        appName,
        studentName: `${row.student.firstName} ${row.student.lastName}`,
        disciplineName: event.discipline.name,
        eventName: event.name,
        eventDate,
      },
      { assessmentId: dedupKey },
    );
    if (result.ok) sent++;
  }

  return sent;
}
