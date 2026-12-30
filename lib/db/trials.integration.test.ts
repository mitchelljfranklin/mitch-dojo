import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createLocation, deleteLocation } from "@/lib/db/locations";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import { updateCommunicationsSettings } from "@/lib/settings";
import {
  canTransition,
  createTrialBooking,
  listBookableSessions,
  listTrials,
  setTrialStage,
} from "@/lib/db/trials";
import { createCourse } from "@/lib/db/courses";
import { sendTrialFollowUps } from "@/lib/cron/reminders";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let disciplineId: string;
let courseId: string;
let trialId: string;
let originalDefaultCountry: string | null;

beforeAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.notificationLog.deleteMany({});
  // The booking mirrors the org's default country onto new trials; seed it
  // and restore the original value afterwards.
  const original = await prisma.appSetting.findUnique({
    where: { key: "organization.defaultCountry" },
  });
  originalDefaultCountry =
    typeof original?.value === "string" ? original.value : null;
  await prisma.appSetting.upsert({
    where: { key: "organization.defaultCountry" },
    update: { value: "AU", category: "organization" },
    create: {
      key: "organization.defaultCountry",
      category: "organization",
      value: "AU",
    },
  });
  const location = await createLocation({
    name: `Trial Dojo ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 50,
  });
  locationId = location.id;
  const discipline = await createDiscipline(`Trial Karate ${suffix}`);
  disciplineId = discipline.id;
  const course = await prisma.course.create({
    data: { name: `Trial Course ${suffix}`, locationId, disciplineId },
  });
  courseId = course.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  // Restore the default country the suite overwrote.
  if (originalDefaultCountry === null) {
    await prisma.appSetting
      .deleteMany({ where: { key: "organization.defaultCountry" } })
      .catch(() => undefined);
  } else {
    await prisma.appSetting.upsert({
      where: { key: "organization.defaultCountry" },
      update: { value: originalDefaultCountry, category: "organization" },
      create: {
        key: "organization.defaultCountry",
        category: "organization",
        value: originalDefaultCountry,
      },
    });
  }
  await prisma.notificationLog.deleteMany({});
  await prisma.classSession.deleteMany({ where: { courseId } });
  await prisma.course
    .delete({ where: { id: courseId } })
    .catch(() => undefined);
  await prisma.student
    .deleteMany({ where: { lastName: { contains: suffix } } })
    .catch(() => undefined);
  await deleteDiscipline(disciplineId).catch(() => undefined);
  await deleteLocation(locationId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("trial stage transitions", () => {
  it("allows the documented transitions only", () => {
    expect(canTransition("NEW", "CONTACTED")).toBe(true);
    expect(canTransition("FIRST_CLASS", "CONVERTED")).toBe(true);
    expect(canTransition("NEW", "CONVERTED")).toBe(false);
    expect(canTransition("CONVERTED", "LOST")).toBe(false);
    expect(canTransition("LOST", "CONTACTED")).toBe(true);
  });

  it("converts a trial to an active member with convertedAt", async () => {
    trialId = await prisma.student
      .create({
        data: {
          firstName: "Pipeline",
          lastName: `Trial${suffix}`,
          status: "TRIAL",
          trialStage: "FIRST_CLASS",
          locations: { create: { locationId, isPrimary: true } },
          disciplines: { create: { disciplineId } },
        },
        select: { id: true },
      })
      .then((student) => student.id);

    await setTrialStage(trialId, "CONVERTED");

    const student = await prisma.student.findUnique({ where: { id: trialId } });
    expect(student?.status).toBe("ACTIVE");
    expect(student?.trialStage).toBe("CONVERTED");
    expect(student?.convertedAt).not.toBeNull();
  });

  it("marks a lost trial inactive and allows reactivation into the pipeline", async () => {
    // CONVERTED is terminal — a lost trial must come from an open stage.
    const lostTrialId = await prisma.student
      .create({
        data: {
          firstName: "Churned",
          lastName: `Trial${suffix}`,
          status: "TRIAL",
          trialStage: "FIRST_CLASS",
          locations: { create: { locationId, isPrimary: true } },
        },
        select: { id: true },
      })
      .then((student) => student.id);

    await setTrialStage(lostTrialId, "LOST");
    const lost = await prisma.student.findUnique({
      where: { id: lostTrialId },
    });
    expect(lost?.status).toBe("INACTIVE");
    expect(lost?.trialStage).toBe("LOST");

    await setTrialStage(lostTrialId, "CONTACTED");
    const revived = await prisma.student.findUnique({
      where: { id: lostTrialId },
    });
    expect(revived?.status).toBe("TRIAL");
    expect(revived?.trialStage).toBe("CONTACTED");
  });
});

describe.skipIf(!hasTestDatabase)("website booking", () => {
  it("creates a TRIAL student with location, discipline, and a booking note", async () => {
    const result = await createTrialBooking({
      bookingFor: "adult",
      firstName: "Website",
      lastName: `Lead${suffix}`,
      guardianName: null,
      guardianRelationship: null,
      email: `lead-${suffix}@example.com`,
      phone: null,
      locationId,
      disciplineId,
      sessionDate: "2026-09-20",
      sessionCourseName: `Trial Course ${suffix}`,
    });
    expect(result.outcome).toBe("created");
    if (result.outcome !== "created") throw new Error("expected created");

    const student = await prisma.student.findUnique({
      where: { id: result.studentId },
      include: { locations: true, disciplines: true },
    });
    expect(student?.status).toBe("TRIAL");
    expect(student?.trialStage).toBe("NEW");
    expect(student?.locations).toHaveLength(1);
    expect(student?.disciplines).toHaveLength(1);
    expect(student?.notes).toContain("Booked via website");
    // Adult bookings leave the guardian fields untouched, and the org's
    // default country is preselected (mirrors the manual student form).
    expect(student?.guardianEmail).toBeNull();
    expect(student?.guardianRelationship).toBeNull();
    expect(student?.country).toBe("AU");
  });

  it("stores a child booking's contact on the guardian fields only", async () => {
    const result = await createTrialBooking({
      bookingFor: "child",
      firstName: "Kid",
      lastName: `Lead${suffix}`,
      guardianName: `Guardian ${suffix}`,
      guardianRelationship: "Mother",
      email: `kid-lead-${suffix}@example.com`,
      phone: "0412 345 678",
      locationId,
      disciplineId,
      sessionDate: null,
      sessionCourseName: null,
    });
    expect(result.outcome).toBe("created");
    if (result.outcome !== "created") throw new Error("expected created");

    const student = await prisma.student.findUnique({
      where: { id: result.studentId },
    });
    // The entered contact is the guardian's — it lives on the guardian
    // fields ONLY. Student.email is unique, and copying the guardian's
    // address onto every child would block a second sibling booking.
    // Reminders and portal links fall back to the guardian.
    expect(student?.email).toBeNull();
    expect(student?.phone).toBeNull();
    expect(student?.guardianName).toBe(`Guardian ${suffix}`);
    expect(student?.guardianRelationship).toBe("Mother");
    expect(student?.guardianEmail).toBe(`kid-lead-${suffix}@example.com`);
    expect(student?.guardianPhone).toBe("0412 345 678");
    expect(student?.country).toBe("AU");
    expect(student?.notes).toContain("Booked by the guardian");

    await prisma.student.delete({ where: { id: result.studentId } });
  });

  it("lowercases booking emails for adults and guardians", async () => {
    const adult = await createTrialBooking({
      bookingFor: "adult",
      firstName: "Mixed",
      lastName: `Case${suffix}`,
      guardianName: null,
      guardianRelationship: null,
      email: `  Mixed-Adult-${suffix}@Example.COM  `,
      phone: null,
      locationId,
      disciplineId,
      sessionDate: null,
      sessionCourseName: null,
    });
    expect(adult.outcome).toBe("created");
    if (adult.outcome !== "created") throw new Error("expected created");
    const adultStudent = await prisma.student.findUnique({
      where: { id: adult.studentId },
    });
    expect(adultStudent?.email).toBe(
      `mixed-adult-${suffix}@example.com`.toLowerCase(),
    );

    const child = await createTrialBooking({
      bookingFor: "child",
      firstName: "Mixed",
      lastName: `Guardian${suffix}`,
      guardianName: `Guardian ${suffix}`,
      guardianRelationship: "Mother",
      email: `  Mixed-Guardian-${suffix}@Example.COM  `,
      phone: null,
      locationId,
      disciplineId,
      sessionDate: null,
      sessionCourseName: null,
    });
    expect(child.outcome).toBe("created");
    if (child.outcome !== "created") throw new Error("expected created");
    const childStudent = await prisma.student.findUnique({
      where: { id: child.studentId },
    });
    expect(childStudent?.guardianEmail).toBe(
      `mixed-guardian-${suffix}@example.com`,
    );
    expect(childStudent?.email).toBeNull();

    await prisma.student.deleteMany({
      where: { id: { in: [adult.studentId, child.studentId] } },
    });
  });

  it("lets one guardian book several children with the same email", async () => {
    const guardianEmail = `parent-${suffix}@example.com`;
    const first = await createTrialBooking({
      bookingFor: "child",
      firstName: "Elder",
      lastName: `Sibling${suffix}`,
      guardianName: `Guardian ${suffix}`,
      guardianRelationship: "Father",
      email: guardianEmail,
      phone: null,
      locationId,
      disciplineId,
      sessionDate: null,
      sessionCourseName: null,
    });
    expect(first.outcome).toBe("created");

    // Second child, same guardian address — must NOT be flagged as a
    // duplicate (the guardian's email is not the child's identity).
    const second = await createTrialBooking({
      bookingFor: "child",
      firstName: "Younger",
      lastName: `Sibling${suffix}`,
      guardianName: `Guardian ${suffix}`,
      guardianRelationship: "Father",
      email: guardianEmail,
      phone: null,
      locationId,
      disciplineId,
      sessionDate: null,
      sessionCourseName: null,
    });
    expect(second.outcome).toBe("created");

    // Booking the SAME child again (same name + guardian email) is caught.
    const rebook = await createTrialBooking({
      bookingFor: "child",
      firstName: "Younger",
      lastName: `Sibling${suffix}`,
      guardianName: `Guardian ${suffix}`,
      guardianRelationship: "Father",
      email: guardianEmail,
      phone: null,
      locationId,
      disciplineId,
      sessionDate: null,
      sessionCourseName: null,
    });
    expect(rebook.outcome).toBe("duplicate");

    const students = await prisma.student.findMany({
      where: { guardianEmail, lastName: `Sibling${suffix}` },
      select: { id: true, guardianEmail: true, email: true },
    });
    expect(students).toHaveLength(2);
    for (const student of students) {
      expect(student.guardianEmail).toBe(guardianEmail);
      expect(student.email).toBeNull();
    }

    await prisma.student.deleteMany({
      where: { guardianEmail, lastName: `Sibling${suffix}` },
    });
  });

  it("flags a duplicate email instead of creating a second student", async () => {
    const result = await createTrialBooking({
      bookingFor: "adult",
      firstName: "Website",
      lastName: `Lead${suffix}`,
      guardianName: null,
      guardianRelationship: null,
      email: `lead-${suffix}@example.com`,
      phone: null,
      locationId,
      disciplineId,
      sessionDate: null,
      sessionCourseName: null,
    });
    expect(result.outcome).toBe("duplicate");
  });

  it("records the booked class date as the follow-up anchor", async () => {
    const bookedFor = new Date();
    bookedFor.setUTCHours(0, 0, 0, 0);
    // Two UTC days ahead keeps the 06:00 local session in the future in every
    // server timezone.
    bookedFor.setUTCDate(bookedFor.getUTCDate() + 2);
    const anchorCourse = await prisma.course.create({
      data: { name: `Anchor Course ${suffix}`, locationId, disciplineId },
    });
    await prisma.trainingTime.create({
      data: {
        courseId: anchorCourse.id,
        weekday: bookedFor.getUTCDay(),
        startTime: "06:00",
        endTime: "07:00",
        trialBookable: true,
      },
    });
    const session = await prisma.classSession.create({
      data: {
        courseId: anchorCourse.id,
        locationId,
        date: bookedFor,
        startTime: "06:00",
        endTime: "07:00",
      },
    });

    const result = await createTrialBooking({
      bookingFor: "adult",
      firstName: "Anchor",
      lastName: `Lead${suffix}`,
      guardianName: null,
      guardianRelationship: null,
      email: `anchor-${suffix}@example.com`,
      phone: null,
      locationId,
      disciplineId,
      sessionDate: "future",
      sessionCourseName: `Anchor Course ${suffix}`,
      sessionId: session.id,
    });
    expect(result.outcome).toBe("created");
    if (result.outcome !== "created") throw new Error("expected created");

    const student = await prisma.student.findUnique({
      where: { id: result.studentId },
      select: { trialBookedFor: true },
    });
    expect(student?.trialBookedFor?.getTime()).toBe(bookedFor.getTime());

    await prisma.classSession.deleteMany({
      where: { courseId: anchorCourse.id },
    });
    await prisma.trainingTime.deleteMany({
      where: { courseId: anchorCourse.id },
    });
    await prisma.course.delete({ where: { id: anchorCourse.id } });
    await prisma.student.delete({ where: { id: result.studentId } });
  });
});

describe.skipIf(!hasTestDatabase)("bookable sessions", () => {
  it("lists upcoming scheduled sessions for active courses", async () => {
    const future = new Date();
    future.setDate(future.getDate() + 3);
    future.setUTCHours(0, 0, 0, 0);
    await prisma.classSession.create({
      data: {
        courseId,
        locationId,
        date: future,
        startTime: "18:00",
        endTime: "19:00",
      },
    });
    // Sessions are generated from weekly slots; the bookable filter matches
    // sessions back to their slot, so the slot must exist and allow trials.
    await prisma.trainingTime.create({
      data: {
        courseId,
        weekday: future.getUTCDay(),
        startTime: "18:00",
        endTime: "19:00",
      },
    });

    const sessions = await listBookableSessions();
    const ours = sessions.find((session) =>
      session.courseName.includes(suffix),
    );
    expect(ours).toBeDefined();
    expect(ours?.disciplineId).toBe(disciplineId);
  });

  it("hides sessions whose weekly slot is not trial bookable", async () => {
    const future = new Date();
    future.setDate(future.getDate() + 4);
    future.setUTCHours(0, 0, 0, 0);
    const session = await prisma.classSession.create({
      data: {
        courseId,
        locationId,
        date: future,
        startTime: "19:30",
        endTime: "20:30",
      },
    });

    // Slot exists but opted out of trials — the session stays hidden even
    // though it is scheduled at an active course.
    await prisma.trainingTime.create({
      data: {
        courseId,
        weekday: future.getUTCDay(),
        startTime: "19:30",
        endTime: "20:30",
        trialBookable: false,
      },
    });
    const optedOut = await listBookableSessions();
    expect(optedOut.filter((row) => row.id === session.id)).toHaveLength(0);

    // Flipping the slot to bookable reveals the session immediately.
    await prisma.trainingTime.updateMany({
      where: { courseId, startTime: "19:30" },
      data: { trialBookable: true },
    });
    const optedIn = await listBookableSessions();
    expect(optedIn.some((row) => row.id === session.id)).toBe(true);
  });
});

describe.skipIf(!hasTestDatabase)("trial follow-up emails", () => {
  it("emails open trials past the window once and never repeats", async () => {
    await updateCommunicationsSettings({
      trialFollowUpsEnabled: true,
      trialFollowUpDaysAfterJoin: 3,
    });

    // The pipeline trial from earlier tests joined recently — backdate it.
    const old = new Date();
    old.setDate(old.getDate() - 5);
    await prisma.student.update({
      where: { id: trialId! },
      data: {
        status: "TRIAL",
        trialStage: "FIRST_CLASS",
        joinedAt: old,
        email: `trial-${suffix}@example.com`,
      },
    });

    await sendTrialFollowUps(new Date());

    const logs = await prisma.notificationLog.findMany({
      where: { assessmentId: `trial-followup:${trialId}` },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]!.type).toBe("TRIALFOLLOWUP");

    await sendTrialFollowUps(new Date());
    expect(
      (
        await prisma.notificationLog.findMany({
          where: { assessmentId: `trial-followup:${trialId}` },
        })
      ).length,
    ).toBe(1);
  });

  it("skips trials inside the follow-up window and converted ones", async () => {
    const fresh = await prisma.student.create({
      data: {
        firstName: "Fresh",
        lastName: `Trial${suffix}`,
        status: "TRIAL",
        trialStage: "NEW",
        email: `fresh-${suffix}@example.com`,
        locations: { create: { locationId, isPrimary: true } },
      },
      select: { id: true },
    });

    await sendTrialFollowUps(new Date());
    const logs = await prisma.notificationLog.findMany({
      where: { assessmentId: `trial-followup:${fresh.id}` },
    });
    expect(logs).toHaveLength(0);

    await prisma.student.delete({ where: { id: fresh.id } });
  });

  it("anchors the window on the booked class date, not the join date", async () => {
    const booked = new Date();
    booked.setDate(booked.getDate() - 5);

    const student = await prisma.student.create({
      data: {
        firstName: "Booked",
        lastName: `Trial${suffix}`,
        status: "TRIAL",
        trialStage: "NEW",
        email: `booked-${suffix}@example.com`,
        joinedAt: new Date(),
        trialBookedFor: booked,
        locations: { create: { locationId, isPrimary: true } },
      },
      select: { id: true },
    });

    await sendTrialFollowUps(new Date());
    const logs = await prisma.notificationLog.findMany({
      where: { assessmentId: `trial-followup:${student.id}` },
    });
    expect(logs).toHaveLength(1);

    await prisma.student.delete({ where: { id: student.id } });
  });

  it("never follows up before a future booked class", async () => {
    const joinedLongAgo = new Date();
    joinedLongAgo.setDate(joinedLongAgo.getDate() - 10);
    const bookedInFuture = new Date();
    bookedInFuture.setDate(bookedInFuture.getDate() + 5);

    const student = await prisma.student.create({
      data: {
        firstName: "Upcoming",
        lastName: `Trial${suffix}`,
        status: "TRIAL",
        trialStage: "NEW",
        email: `upcoming-${suffix}@example.com`,
        joinedAt: joinedLongAgo,
        trialBookedFor: bookedInFuture,
        locations: { create: { locationId, isPrimary: true } },
      },
      select: { id: true },
    });

    await sendTrialFollowUps(new Date());
    const logs = await prisma.notificationLog.findMany({
      where: { assessmentId: `trial-followup:${student.id}` },
    });
    expect(logs).toHaveLength(0);

    await prisma.student.delete({ where: { id: student.id } });
  });

  it.each(["Asia/Tokyo", "America/New_York"])(
    "uses local-day boundaries for real joinedAt in %s",
    async (timezone) => {
      await updateCommunicationsSettings({
        trialFollowUpsEnabled: true,
        trialFollowUpDaysAfterJoin: 3,
      });
      const previousTimezone = process.env.TZ;
      process.env.TZ = timezone;
      const now = new Date(2026, 11, 27, 1, 0);
      const dueJoined = new Date(2026, 11, 24, 23, 30);
      const notDueJoined = new Date(2026, 11, 25, 0, 30);
      const dueEmail = `tz-due-${suffix}-${timezone.replace(/\W/g, "")}@example.com`;
      const notDueEmail = `tz-notdue-${suffix}-${timezone.replace(/\W/g, "")}@example.com`;
      const due = await prisma.student.create({
        data: {
          firstName: "Due",
          lastName: `Trial${suffix}`,
          status: "TRIAL",
          trialStage: "FIRST_CLASS",
          email: dueEmail,
          joinedAt: dueJoined,
        },
        select: { id: true },
      });
      const notDue = await prisma.student.create({
        data: {
          firstName: "NotDue",
          lastName: `Trial${suffix}`,
          status: "TRIAL",
          trialStage: "FIRST_CLASS",
          email: notDueEmail,
          joinedAt: notDueJoined,
        },
        select: { id: true },
      });
      try {
        await sendTrialFollowUps(now);
        expect(
          await prisma.notificationLog.count({
            where: { assessmentId: `trial-followup:${due.id}` },
          }),
        ).toBe(1);
        expect(
          await prisma.notificationLog.count({
            where: { assessmentId: `trial-followup:${notDue.id}` },
          }),
        ).toBe(0);
      } finally {
        if (previousTimezone === undefined) delete process.env.TZ;
        else process.env.TZ = previousTimezone;
        await prisma.notificationLog.deleteMany({
          where: {
            assessmentId: {
              in: [`trial-followup:${due.id}`, `trial-followup:${notDue.id}`],
            },
          },
        });
        await prisma.student.deleteMany({
          where: { id: { in: [due.id, notDue.id] } },
        });
      }
    },
  );

  it("shows pipeline stats via listTrials", async () => {
    const { rows } = await listTrials();
    const ours = rows.find((row) => row.studentId === trialId);
    expect(ours).toBeDefined();
    expect(ours?.stage).toBe("FIRST_CLASS");
    expect(ours?.locationNames).toContain(`Trial Dojo ${suffix}`);
  });

  it("calculates conversion rate from all-time converted and lost trials", async () => {
    const before = await listTrials();
    const convertedBefore = before.rows.filter(
      (row) => row.stage === "CONVERTED",
    ).length;
    const lostBefore = before.rows.filter((row) => row.stage === "LOST").length;
    const now = new Date();
    const previousMonth = new Date(
      now.getFullYear(),
      now.getMonth() - 1,
      15,
      12,
      0,
    );
    const oldConverted = await prisma.student.create({
      data: {
        firstName: "OldConverted",
        lastName: `Trial${suffix}`,
        status: "ACTIVE",
        trialStage: "CONVERTED",
        convertedAt: previousMonth,
      },
      select: { id: true },
    });
    const lost = await prisma.student.create({
      data: {
        firstName: "Lost",
        lastName: `Trial${suffix}`,
        status: "INACTIVE",
        trialStage: "LOST",
      },
      select: { id: true },
    });

    const after = await listTrials();
    expect(
      after.rows.find((row) => row.studentId === oldConverted.id)?.stage,
    ).toBe("CONVERTED");
    expect(after.rows.find((row) => row.studentId === lost.id)?.stage).toBe(
      "LOST",
    );
    expect(after.convertedThisMonth).toBe(before.convertedThisMonth);
    expect(after.lostCount).toBe(lostBefore + 1);

    const totalConverted = convertedBefore + 1;
    const totalLost = lostBefore + 1;
    const expectedRate = Math.round(
      (totalConverted / (totalConverted + totalLost)) * 100,
    );
    expect(after.conversionRate).toBe(expectedRate);
  });
});

describe.skipIf(!hasTestDatabase)("trial slot capacity", () => {
  let capacityCourseId: string;

  afterAll(async () => {
    if (capacityCourseId) {
      await prisma.classSession.deleteMany({
        where: { courseId: capacityCourseId },
      });
      await prisma.course
        .delete({ where: { id: capacityCourseId } })
        .catch(() => undefined);
    }
  });

  async function book(sessionId: string, email: string) {
    return createTrialBooking({
      bookingFor: "adult",
      firstName: "Capacity",
      lastName: `Prospect${suffix}`,
      guardianName: null,
      guardianRelationship: null,
      email,
      phone: null,
      locationId,
      disciplineId,
      sessionDate: null,
      sessionCourseName: null,
      sessionId,
    });
  }

  it("refuses a booking once the weekly slot is full", async () => {
    // Use tomorrow so the class is always in the future (today's already-
    // started slots are hidden from the booking list). Session dates are UTC
    // midnight of the local calendar day (see utcMidnightOf).
    const now = new Date();
    const day = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1),
    );
    const weekday = day.getUTCDay();

    capacityCourseId = await createCourse({
      name: `Capacity Course ${suffix}`,
      description: null,
      locationId,
      disciplineId,
      trainerId: null,
      isActive: true,
      trainingTimes: [
        {
          weekday,
          startTime: "07:00",
          endTime: "08:00",
          trialBookable: true,
          capacity: 1,
        },
      ],
    });

    const session = await prisma.classSession.create({
      data: {
        courseId: capacityCourseId,
        locationId,
        date: day,
        startTime: "07:00",
        endTime: "08:00",
      },
    });

    const first = await book(session.id, `cap-1-${suffix}@example.com`);
    expect(first.outcome).toBe("created");

    // The slot now reports full to the booking page.
    const bookable = await listBookableSessions();
    const ours = bookable.find((entry) => entry.id === session.id);
    expect(ours?.full).toBe(true);

    const second = await book(session.id, `cap-2-${suffix}@example.com`);
    expect(second.outcome).toBe("full");

    // The same weekly slot on another date has its own capacity.
    const nextWeek = new Date(day);
    nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
    const nextSession = await prisma.classSession.create({
      data: {
        courseId: capacityCourseId,
        locationId,
        date: nextWeek,
        startTime: "07:00",
        endTime: "08:00",
      },
      select: { id: true },
    });
    const nextBookable = (await listBookableSessions()).find(
      (entry) => entry.id === nextSession.id,
    );
    expect(nextBookable?.remainingSpots).toBe(1);
    expect(nextBookable?.full).toBe(false);
    const nextWeekBooking = await book(
      nextSession.id,
      `cap-next-${suffix}@example.com`,
    );
    expect(nextWeekBooking.outcome).toBe("created");
    const nextBookableAfter = (await listBookableSessions()).find(
      (entry) => entry.id === nextSession.id,
    );
    expect(nextBookableAfter?.full).toBe(true);
  });

  it("serializes concurrent bookings against per-date capacity", async () => {
    const now = new Date();
    const day = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 2),
    );
    const weekday = day.getUTCDay();
    let raceCourseId: string | null = null;
    const lockControl = { release: () => {} };
    let blocker: Promise<unknown> | null = null;
    let first: ReturnType<typeof book> | null = null;
    let second: ReturnType<typeof book> | null = null;
    try {
      raceCourseId = await createCourse({
        name: `Capacity Race Course ${suffix}`,
        description: null,
        locationId,
        disciplineId,
        trainerId: null,
        isActive: true,
        trainingTimes: [
          {
            weekday,
            startTime: "09:00",
            endTime: "10:00",
            trialBookable: true,
            capacity: 1,
          },
        ],
      });
      const session = await prisma.classSession.create({
        data: {
          courseId: raceCourseId,
          locationId,
          date: day,
          startTime: "09:00",
          endTime: "10:00",
        },
        select: { id: true },
      });
      let signalLocked!: () => void;
      const lockReady = new Promise<void>((resolve) => {
        signalLocked = resolve;
      });
      const lockGate = new Promise<void>((resolve) => {
        lockControl.release = resolve;
      });
      blocker = prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`
            SELECT id FROM class_sessions WHERE id = ${session.id} FOR UPDATE
          `;
          signalLocked();
          await lockGate;
        },
        { timeout: 15_000 },
      );
      await lockReady;

      first = book(session.id, `race-1-${suffix}@example.com`);
      second = book(session.id, `race-2-${suffix}@example.com`);
      const deadline = Date.now() + 5000;
      let bothWaiting = false;
      while (!bothWaiting && Date.now() < deadline) {
        const waiting = await prisma.$queryRaw<{ count: number }[]>`
          SELECT count(*)::int AS count
          FROM pg_stat_activity
          WHERE wait_event_type = 'Lock'
            AND state = 'active'
            AND query ILIKE '%FROM class_sessions%'
            AND query ILIKE '%FOR UPDATE%'
        `;
        bothWaiting = (waiting[0]?.count ?? 0) >= 2;
        if (!bothWaiting) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
      }
      lockControl.release();
      await blocker;
      blocker = null;
      expect(bothWaiting).toBe(true);

      const results = await Promise.all([first, second]);
      const outcomes = results.map((result) => result.outcome).sort();
      expect(outcomes).toEqual(["created", "full"]);
      expect(
        await prisma.student.count({
          where: {
            status: "TRIAL",
            trialBookedFor: day,
            trialTrainingTime: {
              courseId: raceCourseId,
              weekday,
              startTime: "09:00",
            },
          },
        }),
      ).toBe(1);
    } finally {
      lockControl.release();
      if (blocker) await blocker.catch(() => undefined);
      if (first || second) {
        await Promise.allSettled([first, second]);
      }
      await prisma.student.deleteMany({
        where: {
          email: {
            in: [
              `race-1-${suffix}@example.com`,
              `race-2-${suffix}@example.com`,
            ],
          },
        },
      });
      if (raceCourseId) {
        await prisma.course
          .delete({ where: { id: raceCourseId } })
          .catch(() => undefined);
      }
    }
  });
});
