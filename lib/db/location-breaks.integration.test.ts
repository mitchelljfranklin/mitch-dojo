import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  createCalendarBreak,
  deleteCalendarBreak,
  listCalendarBreaks,
  previewCalendarBreakImpact,
  updateCalendarBreak,
} from "@/lib/db/location-breaks";
import { ensureUpcomingSessions } from "@/lib/db/sessions";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import { createLocation, deleteLocation } from "@/lib/db/locations";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationAId: string;
let locationBId: string;
let disciplineId: string;
let courseAId: string;
let courseBId: string;

// Mirrors ensureUpcomingSessions: a LOCAL calendar day stored as UTC midnight.
function utcDay(offset: number): Date {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  return new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()));
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

async function createSession(courseId: string, locationId: string, date: Date) {
  return prisma.classSession.create({
    data: {
      courseId,
      locationId,
      date,
      startTime: "18:00",
      endTime: "19:00",
    },
    select: { id: true },
  });
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const locationA = await createLocation({
    name: `Breaks Dojo A ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 0,
  });
  const locationB = await createLocation({
    name: `Breaks Dojo B ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 1,
  });
  locationAId = locationA.id;
  locationBId = locationB.id;

  const discipline = await createDiscipline(`Breaks Karate ${suffix}`);
  disciplineId = discipline.id;

  const courseA = await prisma.course.create({
    data: {
      name: `Breaks Course A ${suffix}`,
      locationId: locationAId,
      disciplineId,
    },
  });
  const courseB = await prisma.course.create({
    data: {
      name: `Breaks Course B ${suffix}`,
      locationId: locationBId,
      disciplineId,
    },
  });
  courseAId = courseA.id;
  courseBId = courseB.id;
});

beforeEach(async () => {
  if (!hasTestDatabase) return;
  await prisma.calendarBreak.deleteMany({});
  await prisma.classSession.deleteMany({
    where: { courseId: { in: [courseAId, courseBId] } },
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.calendarBreak.deleteMany({});
  await prisma.classSession.deleteMany({
    where: { courseId: { in: [courseAId, courseBId] } },
  });
  await prisma.course
    .deleteMany({ where: { id: { in: [courseAId, courseBId] } } })
    .catch(() => undefined);
  await deleteDiscipline(disciplineId).catch(() => undefined);
  await deleteLocation(locationAId).catch(() => undefined);
  await deleteLocation(locationBId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("calendar breaks", () => {
  it("cancels sessions at the chosen location only, and restores them on delete", async () => {
    const day = utcDay(3);
    const atA = await createSession(courseAId, locationAId, day);
    const atB = await createSession(courseBId, locationBId, day);
    const laterAtA = await createSession(courseAId, locationAId, utcDay(10));

    const breakId = await createCalendarBreak({
      name: "Dojo A maintenance",
      locationId: locationAId,
      startDate: isoDay(day),
      endDate: isoDay(day),
      notes: null,
    });

    await expect(
      prisma.classSession.findUniqueOrThrow({ where: { id: atA.id } }),
    ).resolves.toMatchObject({
      status: "CANCELLED",
      cancelledByBreakId: breakId,
    });
    await expect(
      prisma.classSession.findUniqueOrThrow({ where: { id: atB.id } }),
    ).resolves.toMatchObject({ status: "SCHEDULED", cancelledByBreakId: null });
    await expect(
      prisma.classSession.findUniqueOrThrow({ where: { id: laterAtA.id } }),
    ).resolves.toMatchObject({ status: "SCHEDULED" });

    const listed = await listCalendarBreaks();
    expect(listed.find((entry) => entry.id === breakId)).toMatchObject({
      name: "Dojo A maintenance",
      locationName: `Breaks Dojo A ${suffix}`,
      cancelledSessionCount: 1,
    });

    await deleteCalendarBreak(breakId);

    await expect(
      prisma.classSession.findUniqueOrThrow({ where: { id: atA.id } }),
    ).resolves.toMatchObject({ status: "SCHEDULED", cancelledByBreakId: null });
  });

  it("previews sessions to cancel and restore without mutating state", async () => {
    const day = utcDay(7);
    const later = utcDay(15);
    const first = await createSession(courseAId, locationAId, day);
    await createSession(courseAId, locationAId, later);

    const before = await previewCalendarBreakImpact({
      locationId: locationAId,
      startDate: isoDay(day),
      endDate: isoDay(day),
    });
    expect(before).toEqual({ sessionsToCancel: 1, sessionsToRestore: 0 });
    await expect(
      prisma.classSession.findUniqueOrThrow({ where: { id: first.id } }),
    ).resolves.toMatchObject({ status: "SCHEDULED" });

    const breakId = await createCalendarBreak({
      name: "Preview only",
      locationId: locationAId,
      startDate: isoDay(day),
      endDate: isoDay(day),
      notes: null,
    });

    const after = await previewCalendarBreakImpact({
      breakId,
      locationId: locationAId,
      startDate: isoDay(later),
      endDate: isoDay(later),
    });
    expect(after).toEqual({ sessionsToCancel: 1, sessionsToRestore: 1 });
    await expect(
      prisma.classSession.findUniqueOrThrow({ where: { id: first.id } }),
    ).resolves.toMatchObject({ status: "CANCELLED" });
  });

  it("applies a school-wide break to every location", async () => {
    const day = utcDay(4);
    const atA = await createSession(courseAId, locationAId, day);
    const atB = await createSession(courseBId, locationBId, day);

    await createCalendarBreak({
      name: "Christmas closure",
      locationId: null,
      startDate: isoDay(day),
      endDate: isoDay(day),
      notes: null,
    });

    for (const session of [atA, atB]) {
      await expect(
        prisma.classSession.findUniqueOrThrow({ where: { id: session.id } }),
      ).resolves.toMatchObject({ status: "CANCELLED" });
    }
  });

  it("moves the cancellation window when the break is edited", async () => {
    const first = utcDay(5);
    const second = utcDay(12);
    const early = await createSession(courseAId, locationAId, first);
    const late = await createSession(courseAId, locationAId, second);

    const breakId = await createCalendarBreak({
      name: "Trip",
      locationId: locationAId,
      startDate: isoDay(first),
      endDate: isoDay(first),
      notes: null,
    });

    await updateCalendarBreak(breakId, {
      name: "Trip",
      locationId: locationAId,
      startDate: isoDay(second),
      endDate: isoDay(second),
      notes: null,
    });

    await expect(
      prisma.classSession.findUniqueOrThrow({ where: { id: early.id } }),
    ).resolves.toMatchObject({ status: "SCHEDULED" });
    await expect(
      prisma.classSession.findUniqueOrThrow({ where: { id: late.id } }),
    ).resolves.toMatchObject({
      status: "CANCELLED",
      cancelledByBreakId: breakId,
    });
  });

  it("keeps a session cancelled while another break still covers it", async () => {
    const day = utcDay(6);
    const session = await createSession(courseAId, locationAId, day);

    const firstId = await createCalendarBreak({
      name: "First",
      locationId: null,
      startDate: isoDay(day),
      endDate: isoDay(day),
      notes: null,
    });
    const secondId = await createCalendarBreak({
      name: "Second",
      locationId: null,
      startDate: isoDay(day),
      endDate: isoDay(day),
      notes: null,
    });

    await deleteCalendarBreak(firstId);

    await expect(
      prisma.classSession.findUniqueOrThrow({ where: { id: session.id } }),
    ).resolves.toMatchObject({
      status: "CANCELLED",
      cancelledByBreakId: secondId,
    });

    await deleteCalendarBreak(secondId);

    await expect(
      prisma.classSession.findUniqueOrThrow({ where: { id: session.id } }),
    ).resolves.toMatchObject({ status: "SCHEDULED", cancelledByBreakId: null });
  });

  it("stops the scheduler generating sessions inside a break", async () => {
    const tomorrow = utcDay(1);
    const weekday = new Date(
      tomorrow.getUTCFullYear(),
      tomorrow.getUTCMonth(),
      tomorrow.getUTCDate(),
    ).getDay();

    await prisma.trainingTime.create({
      data: {
        courseId: courseAId,
        weekday,
        startTime: "18:00",
        endTime: "19:00",
      },
    });

    const breakId = await createCalendarBreak({
      name: "Closed tomorrow",
      locationId: locationAId,
      startDate: isoDay(tomorrow),
      endDate: isoDay(tomorrow),
      notes: null,
    });

    await ensureUpcomingSessions();

    await expect(
      prisma.classSession.count({
        where: { courseId: courseAId, date: tomorrow },
      }),
    ).resolves.toBe(0);

    await deleteCalendarBreak(breakId);
    await ensureUpcomingSessions();

    await expect(
      prisma.classSession.count({
        where: { courseId: courseAId, date: tomorrow },
      }),
    ).resolves.toBe(1);
  });
});
