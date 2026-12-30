import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  createLocation,
  deleteLocation,
  listLocations,
  updateLocation,
} from "@/lib/db/locations";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts);
// a bare `npm run test` without a database skips it.
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);
const createdIds: string[] = [];

beforeAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.studentLocation.deleteMany({});
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.studentLocation.deleteMany({});
  for (const id of createdIds) {
    await prisma.location.deleteMany({ where: { id } });
  }
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("locations data layer", () => {
  it("creates and lists locations ordered by sort order then name", async () => {
    const second = await createLocation({
      name: `B Dojo ${suffix}`,
      address: null,
      phone: null,
      email: null,
      isActive: true,
      sortOrder: 1,
    });
    const first = await createLocation({
      name: `A Dojo ${suffix}`,
      address: null,
      phone: null,
      email: null,
      isActive: true,
      sortOrder: 0,
    });
    createdIds.push(second.id, first.id);

    const names = (await listLocations()).map((location) => location.name);
    expect(names.indexOf(`A Dojo ${suffix}`)).toBeLessThan(
      names.indexOf(`B Dojo ${suffix}`),
    );
  });

  it("updates a location", async () => {
    const location = await createLocation({
      name: `Updatable ${suffix}`,
      address: null,
      phone: null,
      email: null,
      isActive: true,
      sortOrder: 0,
    });
    createdIds.push(location.id);

    const updated = await updateLocation(location.id, {
      name: `Renamed ${suffix}`,
      address: "1 Dojo St",
      phone: null,
      email: null,
      isActive: false,
      sortOrder: 5,
    });
    expect(updated.name).toBe(`Renamed ${suffix}`);
    expect(updated.isActive).toBe(false);
    expect(updated.address).toBe("1 Dojo St");
  });

  it("refuses to delete a location that has students", async () => {
    const location = await createLocation({
      name: `Occupied ${suffix}`,
      address: null,
      phone: null,
      email: null,
      isActive: true,
      sortOrder: 0,
    });
    createdIds.push(location.id);

    const student = await prisma.student.create({
      data: { firstName: "Occupant", lastName: "Student" },
    });

    // Link via createStudent-equivalent path
    await prisma.studentLocation.create({
      data: { studentId: student.id, locationId: location.id },
    });

    await expect(deleteLocation(location.id)).rejects.toThrow(/deactivate/i);

    await prisma.student.delete({ where: { id: student.id } });
    await deleteLocation(location.id);
    const index = createdIds.indexOf(location.id);
    if (index >= 0) createdIds.splice(index, 1);
  });

  it("refuses to delete a location with class sessions or calendar breaks", async () => {
    const location = await createLocation({
      name: `History ${suffix}`,
      address: null,
      phone: null,
      email: null,
      isActive: true,
      sortOrder: 0,
    });
    createdIds.push(location.id);
    const otherLocation = await createLocation({
      name: `Moved Course ${suffix}`,
      address: null,
      phone: null,
      email: null,
      isActive: true,
      sortOrder: 1,
    });
    createdIds.push(otherLocation.id);
    const discipline = await prisma.discipline.create({
      data: { name: `Location History Discipline ${suffix}` },
    });
    const course = await prisma.course.create({
      data: {
        name: `Location History Course ${suffix}`,
        locationId: otherLocation.id,
        disciplineId: discipline.id,
      },
      select: { id: true },
    });
    const session = await prisma.classSession.create({
      data: {
        courseId: course.id,
        locationId: location.id,
        date: new Date(Date.UTC(2026, 0, 5)),
        startTime: "18:00",
        endTime: "19:00",
      },
      select: { id: true },
    });
    try {
      await expect(deleteLocation(location.id)).rejects.toThrow(
        /sessions recorded/i,
      );
      await prisma.classSession.delete({ where: { id: session.id } });
      await prisma.course.delete({ where: { id: course.id } });
      const calendarBreak = await prisma.calendarBreak.create({
        data: {
          locationId: location.id,
          name: `Location Break ${suffix}`,
          startDate: new Date(Date.UTC(2026, 0, 10)),
          endDate: new Date(Date.UTC(2026, 0, 11)),
        },
        select: { id: true },
      });
      try {
        await expect(deleteLocation(location.id)).rejects.toThrow(
          /calendar breaks assigned/i,
        );
      } finally {
        await prisma.calendarBreak.delete({ where: { id: calendarBreak.id } });
      }
      await deleteLocation(location.id);
      const index = createdIds.indexOf(location.id);
      if (index >= 0) createdIds.splice(index, 1);
    } finally {
      await prisma.classSession
        .deleteMany({ where: { courseId: course.id } })
        .catch(() => undefined);
      await prisma.course
        .deleteMany({ where: { id: course.id } })
        .catch(() => undefined);
      await prisma.calendarBreak
        .deleteMany({ where: { locationId: location.id } })
        .catch(() => undefined);
      await prisma.discipline
        .delete({ where: { id: discipline.id } })
        .catch(() => undefined);
      await deleteLocation(otherLocation.id).catch(() => undefined);
      const otherIndex = createdIds.indexOf(otherLocation.id);
      if (otherIndex >= 0) createdIds.splice(otherIndex, 1);
    }
  });

  it("distinguishes courses, students and missing locations on delete", async () => {
    const location = await createLocation({
      name: `Courseful ${suffix}`,
      address: null,
      phone: null,
      email: null,
      isActive: true,
      sortOrder: 0,
    });
    createdIds.push(location.id);
    const discipline = await prisma.discipline.create({
      data: { name: `Location Discipline ${suffix}` },
    });
    try {
      await prisma.course.create({
        data: {
          name: `Location Course ${suffix}`,
          locationId: location.id,
          disciplineId: discipline.id,
        },
      });
      await expect(deleteLocation(location.id)).rejects.toThrow(
        /courses assigned/i,
      );
      await prisma.course.deleteMany({ where: { locationId: location.id } });
    } finally {
      await prisma.course.deleteMany({ where: { locationId: location.id } });
      await prisma.discipline
        .delete({ where: { id: discipline.id } })
        .catch(() => undefined);
    }
    await expect(deleteLocation("missing-location-id")).rejects.toThrow(
      /not found/i,
    );
  });
});
