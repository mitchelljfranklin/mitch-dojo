import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createStudent, deleteStudent } from "@/lib/db/students";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import {
  addStudentToGradingEvent,
  closeGradingEvent,
  createGradingEvent,
  getGradingEvent,
  getGradingEventReadiness,
  listGradingEvents,
  listUpcomingGradingEvents,
  markGradingStudentsAbsent,
  resendGradingInvite,
  sendGradingInvites,
  setGradingOutcome,
} from "@/lib/db/gradings";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let disciplineId: string;
let studentId: string;
let eventId: string;

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const discipline = await createDiscipline(`Grading Karate ${suffix}`);
  disciplineId = discipline.id;
  await prisma.beltRangeEntry.createMany({
    data: [
      {
        disciplineId,
        name: "White",
        colorHex: "#FFFFFF",
        order: 0,
        requiredTrainings: 0,
      },
      {
        disciplineId,
        name: "Yellow",
        colorHex: "#FFD700",
        order: 1,
        requiredTrainings: 5,
      },
    ],
  });
  // An unranked active member is eligible for the entry belt (required 0).
  studentId = await createStudent({
    firstName: "Grade",
    lastName: `Kid${suffix}`,
    email: null,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: `grade-${suffix}@example.com`,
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
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.gradingEvent.deleteMany({ where: { disciplineId } });
  await prisma.studentBelt.deleteMany({ where: { studentId } });
  if (studentId) await deleteStudent(studentId).catch(() => undefined);
  await prisma.beltRangeEntry.deleteMany({ where: { disciplineId } });
  await deleteDiscipline(disciplineId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("grading events", () => {
  it("snapshots eligible students with their next belt as the target", async () => {
    const { studentCount } = await createGradingEvent({
      disciplineId,
      name: `Autumn grading ${suffix}`,
      date: new Date("2026-10-10"),
      locationId: null,
      notes: null,
      createdById: null,
    });
    expect(studentCount).toBeGreaterThanOrEqual(1);

    const events = await listGradingEvents(disciplineId);
    const event = events.find((row) => row.name === `Autumn grading ${suffix}`);
    expect(event).toBeDefined();
    expect(event?.status).toBe("OPEN");
    eventId = event!.id;

    const detail = await getGradingEvent(eventId);
    const row = detail?.students.find(
      (entry) => entry.student.id === studentId,
    );
    expect(row).toBeDefined();
    expect(row?.targetBeltRangeEntry?.name).toBe("White");
    expect(row?.outcome).toBe("PENDING");
  });

  it("recording a promotion awards the belt once", async () => {
    await setGradingOutcome(eventId, studentId, "PROMOTED", null);

    const belts = await prisma.studentBelt.findMany({ where: { studentId } });
    expect(belts).toHaveLength(1);
    expect(belts[0]?.beltName).toBe("White");

    // Re-setting PROMOTED must not create a second award.
    await setGradingOutcome(eventId, studentId, "PROMOTED", null);
    expect(await prisma.studentBelt.count({ where: { studentId } })).toBe(1);
  });

  it("computes readiness against the event target belt after a promotion", async () => {
    const readiness = await getGradingEventReadiness(eventId);
    const row = readiness.get(studentId);
    expect(row).toBeDefined();
    // The event target snapshot is White (required 0), not the student's
    // current next belt Yellow (required 5).
    expect(row!.nextBeltName).toBe("White");
    expect(row!.requiredTrainings).toBe(0);
    expect(row!.isEligible).toBe(true);
  });

  it("keeps absent candidates on the event target belt", async () => {
    const whiteBelt = await prisma.beltRangeEntry.findFirstOrThrow({
      where: { disciplineId, name: "White" },
      select: { id: true },
    });
    const tempEvent = await prisma.gradingEvent.create({
      data: {
        disciplineId,
        name: `Absent readiness ${suffix}`,
        date: new Date("2026-10-21"),
        students: {
          create: [
            {
              studentId,
              targetBeltRangeEntryId: whiteBelt.id,
              outcome: "ABSENT",
            },
          ],
        },
      },
      select: { id: true },
    });
    const readiness = await getGradingEventReadiness(tempEvent.id);
    const row = readiness.get(studentId);
    expect(row?.nextBeltName).toBe("White");
    expect(row?.requiredTrainings).toBe(0);
    expect(row?.isEligible).toBe(true);
    const eventRow = (await listGradingEvents(disciplineId)).find(
      (entry) => entry.id === tempEvent.id,
    );
    expect(eventRow?.absentCount).toBe(1);
    expect(eventRow?.promotedCount).toBe(0);
    expect(eventRow?.pendingCount).toBe(0);
    await prisma.gradingEvent.delete({ where: { id: tempEvent.id } });
  });

  it("refuses invitation retries for decided candidates", async () => {
    const log = await prisma.notificationLog.create({
      data: {
        assessmentId: `grading-invite:${eventId}:${studentId}`,
        type: "GRADINGINVITE",
        sentTo: "decided@example.test",
        status: "FAILED",
        errorMessage: "SMTP unavailable",
      },
    });
    try {
      const result = await resendGradingInvite({
        eventId,
        studentId,
        logId: log.id,
        sentById: null,
      });
      expect(result.ok).toBe(false);
      const after = await prisma.notificationLog.findUniqueOrThrow({
        where: { id: log.id },
      });
      expect(after.status).toBe("FAILED");
    } finally {
      await prisma.notificationLog.delete({ where: { id: log.id } });
    }
  });

  it("follows the event target belt's requirement change", async () => {
    const whiteBelt = await prisma.beltRangeEntry.findFirstOrThrow({
      where: { disciplineId, name: "White" },
      select: { id: true },
    });
    const tempEvent = await prisma.gradingEvent.create({
      data: {
        disciplineId,
        name: `Requirement change ${suffix}`,
        date: new Date("2026-10-22"),
        students: {
          create: [
            {
              studentId,
              targetBeltRangeEntryId: whiteBelt.id,
              outcome: "PENDING",
            },
          ],
        },
      },
      select: { id: true },
    });
    try {
      await prisma.beltRangeEntry.update({
        where: { id: whiteBelt.id },
        data: { requiredTrainings: 3 },
      });
      const readiness = await getGradingEventReadiness(tempEvent.id);
      const row = readiness.get(studentId);
      expect(row?.nextBeltName).toBe("White");
      expect(row?.requiredTrainings).toBe(3);
    } finally {
      await prisma.beltRangeEntry.update({
        where: { id: whiteBelt.id },
        data: { requiredTrainings: 0 },
      });
      await prisma.gradingEvent.delete({ where: { id: tempEvent.id } });
    }
  });

  it("lists upcoming open grading events", async () => {
    const upcoming = await listUpcomingGradingEvents(5, new Date("2026-01-01"));
    expect(upcoming.some((event) => event.id === eventId)).toBe(true);
    const past = await listUpcomingGradingEvents(5, new Date("2099-01-01"));
    expect(past.some((event) => event.id === eventId)).toBe(false);
  });

  it("manually adds an eligible student to an open event once", async () => {
    const lateStudentId = await createStudent({
      firstName: "Late",
      lastName: `Add${suffix}`,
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

    const added = await addStudentToGradingEvent(eventId, lateStudentId);
    expect(added.status).toBe("added");
    const again = await addStudentToGradingEvent(eventId, lateStudentId);
    expect(again.status).toBe("already_added");

    await prisma.gradingEventStudent.deleteMany({
      where: { eventId, studentId: lateStudentId },
    });
    await deleteStudent(lateStudentId).catch(() => undefined);
  });

  it("refuses late outcomes once an event is closed and bulk-absent is OPEN-only", async () => {
    const tempEvent = await prisma.gradingEvent.create({
      data: {
        disciplineId,
        name: `Closed guard ${suffix}`,
        date: new Date("2026-10-23"),
        students: {
          create: [{ studentId, outcome: "ABSENT" }],
        },
      },
      select: { id: true },
    });
    try {
      await closeGradingEvent(tempEvent.id);
      await expect(
        setGradingOutcome(tempEvent.id, studentId, "PROMOTED", null),
      ).rejects.toThrow("closed");
      await expect(
        markGradingStudentsAbsent(tempEvent.id, [studentId]),
      ).rejects.toThrow("closed");
      // Closing an already-closed event is an idempotent no-op.
      await expect(closeGradingEvent(tempEvent.id)).resolves.toBeUndefined();
    } finally {
      await prisma.gradingEvent.delete({ where: { id: tempEvent.id } });
    }
  });

  it("guards closing pending candidates and bulk-marks absentees", async () => {
    const tempEvent = await prisma.gradingEvent.create({
      data: {
        disciplineId,
        name: `Pending guard ${suffix}`,
        date: new Date("2026-10-20"),
        students: {
          create: [{ studentId, outcome: "PENDING" }],
        },
      },
      select: { id: true },
    });

    await expect(closeGradingEvent(tempEvent.id)).rejects.toThrow("pending");
    const absentCount = await markGradingStudentsAbsent(tempEvent.id, [
      studentId,
    ]);
    expect(absentCount).toBe(1);
    await expect(closeGradingEvent(tempEvent.id)).resolves.toBeUndefined();
    await prisma.gradingEvent.delete({ where: { id: tempEvent.id } });

    const events = await listGradingEvents(disciplineId);
    expect(events[0]?.disciplineName).toBeTruthy();
  });

  it("deduplicates grading invitations per candidate", async () => {
    const inviteEvent = await prisma.gradingEvent.create({
      data: {
        disciplineId,
        name: `Invite dedupe ${suffix}`,
        date: new Date("2026-11-01"),
        students: {
          create: [{ studentId, outcome: "PENDING" }],
        },
      },
      select: { id: true },
    });
    const first = await sendGradingInvites(inviteEvent.id);
    expect(first).toBeGreaterThanOrEqual(0);
    const logCountAfterFirst = await prisma.notificationLog.count({
      where: {
        assessmentId: `grading-invite:${inviteEvent.id}:${studentId}`,
      },
    });
    await sendGradingInvites(inviteEvent.id);
    expect(logCountAfterFirst).toBe(1);
    const logCountAfterSecond = await prisma.notificationLog.count({
      where: {
        assessmentId: `grading-invite:${inviteEvent.id}:${studentId}`,
      },
    });
    expect(logCountAfterSecond).toBe(1);
    await prisma.gradingEvent.delete({ where: { id: inviteEvent.id } });
    await prisma.notificationLog.deleteMany({
      where: {
        assessmentId: `grading-invite:${inviteEvent.id}:${studentId}`,
      },
    });
  });

  it("serializes adding a candidate against concurrent event close", async () => {
    const lateStudentId = await createStudent({
      firstName: "Racer",
      lastName: `Add${suffix}`,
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
    const raceEvent = await prisma.gradingEvent.create({
      data: {
        disciplineId,
        name: `Close race ${suffix}`,
        date: new Date("2026-10-24"),
      },
      select: { id: true },
    });

    let signalLocked: () => void = () => undefined;
    const lockAcquired = new Promise<void>((resolve) => {
      signalLocked = resolve;
    });
    let releaseLock: () => void = () => undefined;
    const holdLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    const closer = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "grading_events" WHERE "id" = ${raceEvent.id} FOR UPDATE`;
      signalLocked();
      await holdLock;
      await tx.gradingEvent.update({
        where: { id: raceEvent.id },
        data: { status: "CLOSED" },
      });
    });

    try {
      await lockAcquired;
      const addPromise = addStudentToGradingEvent(raceEvent.id, lateStudentId);
      await new Promise((resolve) => setTimeout(resolve, 100));
      releaseLock();
      await closer;
      await expect(addPromise).resolves.toEqual({ status: "not_open" });
      expect(
        await prisma.gradingEventStudent.count({
          where: { eventId: raceEvent.id },
        }),
      ).toBe(0);
    } finally {
      releaseLock();
      await closer.catch(() => undefined);
      await prisma.gradingEvent
        .delete({ where: { id: raceEvent.id } })
        .catch(() => undefined);
      await deleteStudent(lateStudentId).catch(() => undefined);
    }
  });

  it("closes the event and refuses closed-event invites", async () => {
    await closeGradingEvent(eventId);
    const detail = await getGradingEvent(eventId);
    expect(detail?.status).toBe("CLOSED");

    const closedAdd = await addStudentToGradingEvent(eventId, studentId);
    expect(closedAdd.status).toBe("not_open");
    await expect(sendGradingInvites(eventId)).rejects.toThrow("closed");
  });
});
