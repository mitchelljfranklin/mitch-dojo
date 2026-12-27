import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createStudent, deleteStudent } from "@/lib/db/students";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import {
  addStudentToGradingEvent,
  closeGradingEvent,
  createGradingEvent,
  getGradingEvent,
  listGradingEvents,
  listUpcomingGradingEvents,
  markGradingStudentsAbsent,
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
    const logCountAfterSecond = await prisma.notificationLog.count({
      where: {
        assessmentId: `grading-invite:${inviteEvent.id}:${studentId}`,
      },
    });
    expect(logCountAfterSecond).toBe(logCountAfterFirst);
    await prisma.gradingEvent.delete({ where: { id: inviteEvent.id } });
    await prisma.notificationLog.deleteMany({
      where: {
        assessmentId: `grading-invite:${inviteEvent.id}:${studentId}`,
      },
    });
  });

  it("closes the event", async () => {
    await closeGradingEvent(eventId);
    const detail = await getGradingEvent(eventId);
    expect(detail?.status).toBe("CLOSED");

    const closedAdd = await addStudentToGradingEvent(eventId, studentId);
    expect(closedAdd.status).toBe("not_open");
  });
});
