import { prisma } from "@/lib/prisma";
import { getDisciplineProgress, recordPromotion } from "@/lib/db/belts";
import { sendEmail } from "@/lib/email/mailer";
import { getOrganizationSettings } from "@/lib/settings";
import { formatDateUtc } from "@/lib/utils";

// A grading day: the eligible students are snapshotted at creation with their
// next belt as the target, then outcomes are recorded (which award the belt).

export async function createGradingEvent(input: {
  disciplineId: string;
  name: string;
  date: Date;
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

  return events.map((event) => ({
    id: event.id,
    disciplineId: event.disciplineId,
    disciplineName: event.discipline.name,
    name: event.name,
    date: event.date,
    status: event.status,
    locationName: event.location?.name ?? null,
    studentCount: event.students.length,
    promotedCount: event.students.filter(
      (student) => student.outcome === "PROMOTED",
    ).length,
  }));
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

  return events.map((event) => ({
    id: event.id,
    disciplineId: event.disciplineId,
    disciplineName: event.discipline.name,
    name: event.name,
    date: event.date,
    status: event.status,
    locationName: event.location?.name ?? null,
    studentCount: event.students.length,
    promotedCount: event.students.filter(
      (student) => student.outcome === "PROMOTED",
    ).length,
  }));
}

export async function getGradingEvent(eventId: string) {
  return prisma.gradingEvent.findUnique({
    where: { id: eventId },
    include: {
      discipline: { select: { id: true, name: true } },
      location: { select: { name: true } },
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
          targetBeltRangeEntry: { select: { name: true } },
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

  try {
    await prisma.gradingEventStudent.create({
      data: {
        eventId,
        studentId,
        targetBeltRangeEntryId: targetBelt.id,
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes("Unique constraint")) {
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
  const row = await prisma.gradingEventStudent.findUnique({
    where: { eventId_studentId: { eventId, studentId } },
    include: { event: { select: { date: true, name: true, status: true } } },
  });
  if (!row) throw new Error("That student is not on this grading event.");
  if (row.event.status !== "OPEN") {
    throw new Error("This grading event is closed.");
  }
  if (row.outcome === "PROMOTED" && outcome !== "PROMOTED") {
    throw new Error("A promoted outcome cannot be changed.");
  }

  // Award the belt once, the first time the outcome is set to PROMOTED.
  if (outcome === "PROMOTED" && row.outcome !== "PROMOTED") {
    if (!row.targetBeltRangeEntryId) {
      throw new Error("This student has no target belt on the event.");
    }
    await recordPromotion({
      studentId,
      beltRangeEntryId: row.targetBeltRangeEntryId,
      awardedAt: row.event.date,
      notes: `Grading event: ${row.event.name}`,
      awardedById: actorId,
    });
  }

  await prisma.gradingEventStudent.update({
    where: { eventId_studentId: { eventId, studentId } },
    data: { outcome },
  });
}

export async function closeGradingEvent(eventId: string): Promise<void> {
  await prisma.gradingEvent.update({
    where: { id: eventId },
    data: { status: "CLOSED" },
  });
}

// Emails the guardians of every still-pending invitee, once per student.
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

  const { name: appName, defaultLocale } = await getOrganizationSettings();
  const eventDate = formatDateUtc(event.date, defaultLocale);
  let sent = 0;

  for (const row of event.students) {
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
      { assessmentId: `grading-invite:${eventId}:${row.student.id}` },
    );
    if (result.ok) sent++;
  }

  return sent;
}
