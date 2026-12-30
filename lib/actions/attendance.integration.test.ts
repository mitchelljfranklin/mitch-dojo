import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  userId: "",
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: mocks.userId,
    permissions: [PERMISSIONS.ATTENDANCE_MARK],
  }),
  getCurrentUser: async () => ({ id: mocks.userId }),
}));

const { addPastAttendanceAction, saveAttendanceAction } =
  await import("@/lib/actions/attendance");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let roleId = "";
let locationId = "";
let disciplineId = "";
let courseId = "";
let studentId = "";
let outsiderId = "";
let cancelledSessionId = "";
let scheduledSessionId = "";

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const role = await prisma.role.create({
    data: {
      name: `Attendance Action ${suffix}`,
      permissions: [PERMISSIONS.ATTENDANCE_MARK],
      isSystem: false,
    },
  });
  roleId = role.id;
  const user = await prisma.user.create({
    data: {
      email: `attendance-${suffix}@example.test`,
      name: "Attendance Tester",
      passwordHash: "not-used",
      roleId,
    },
  });
  mocks.userId = user.id;
  const location = await prisma.location.create({
    data: {
      name: `Attendance Action Dojo ${suffix}`,
      isActive: true,
      sortOrder: 95,
    },
  });
  locationId = location.id;
  const discipline = await prisma.discipline.create({
    data: { name: `Attendance Action Disc ${suffix}` },
  });
  disciplineId = discipline.id;
  const course = await prisma.course.create({
    data: {
      name: `Attendance Action Course ${suffix}`,
      locationId,
      disciplineId,
    },
  });
  courseId = course.id;
  const student = await prisma.student.create({
    data: {
      firstName: "Cancelled",
      lastName: `Kid${suffix}`,
      status: "ACTIVE",
      locations: { create: { locationId, isPrimary: true } },
      disciplines: { create: { disciplineId } },
    },
  });
  studentId = student.id;
  const outsider = await prisma.student.create({
    data: {
      firstName: "Inactive",
      lastName: `Kid${suffix}`,
      status: "INACTIVE",
      locations: { create: { locationId, isPrimary: true } },
      disciplines: { create: { disciplineId } },
    },
  });
  outsiderId = outsider.id;
  const session = await prisma.classSession.create({
    data: {
      courseId,
      locationId,
      date: new Date("2026-12-20T00:00:00.000Z"),
      startTime: "18:00",
      endTime: "19:00",
      status: "CANCELLED",
      cancelledAt: new Date(),
    },
  });
  cancelledSessionId = session.id;
  const scheduled = await prisma.classSession.create({
    data: {
      courseId,
      locationId,
      date: new Date("2026-12-21T00:00:00.000Z"),
      startTime: "18:00",
      endTime: "19:00",
    },
  });
  scheduledSessionId = scheduled.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.attendance.deleteMany({
    where: { session: { courseId } },
  });
  await prisma.classSession.deleteMany({ where: { courseId } });
  await prisma.student
    .deleteMany({ where: { lastName: `Kid${suffix}` } })
    .catch(() => undefined);
  await prisma.course
    .deleteMany({ where: { id: courseId } })
    .catch(() => undefined);
  await prisma.discipline
    .deleteMany({ where: { id: disciplineId } })
    .catch(() => undefined);
  await prisma.location
    .deleteMany({ where: { id: locationId } })
    .catch(() => undefined);
  await prisma.auditLog.deleteMany({ where: { userId: mocks.userId } });
  await prisma.user
    .deleteMany({ where: { id: mocks.userId } })
    .catch(() => undefined);
  await prisma.role
    .deleteMany({ where: { id: roleId } })
    .catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("saveAttendanceAction", () => {
  it("rejects students that are not on the session roster", async () => {
    const form = new FormData();
    form.set("sessionId", scheduledSessionId);
    form.set("studentIds", outsiderId);
    form.set(`s_${outsiderId}`, "PRESENT");
    form.set("includeAll", "0");
    const result = await saveAttendanceAction(undefined, form);
    expect(result).toEqual({
      ok: false,
      message: "One or more students are not on this session's roster.",
    });
    expect(
      await prisma.attendance.count({
        where: { sessionId: scheduledSessionId, studentId: outsiderId },
      }),
    ).toBe(0);

    const validForm = new FormData();
    validForm.set("sessionId", scheduledSessionId);
    validForm.set("studentIds", studentId);
    validForm.set(`s_${studentId}`, "PRESENT");
    validForm.set("includeAll", "0");
    const saved = await saveAttendanceAction(undefined, validForm);
    expect(saved?.ok).toBe(true);
    expect(
      await prisma.attendance.count({
        where: { sessionId: scheduledSessionId, studentId },
      }),
    ).toBe(1);
  });

  it("rejects saves and notes for cancelled sessions", async () => {
    const form = new FormData();
    form.set("sessionId", cancelledSessionId);
    form.set("studentIds", studentId);
    form.set(`s_${studentId}`, "PRESENT");
    form.set("notes", "Should not save");
    const result = await saveAttendanceAction(undefined, form);
    expect(result?.ok).toBe(false);
    expect(
      await prisma.attendance.count({
        where: { sessionId: cancelledSessionId },
      }),
    ).toBe(0);
    const session = await prisma.classSession.findUniqueOrThrow({
      where: { id: cancelledSessionId },
      select: { notes: true },
    });
    expect(session.notes).toBeNull();
  });
});

describe.skipIf(!hasTestDatabase)("addPastAttendanceAction", () => {
  async function backfillOnTz(dateIso: string, timezone: string) {
    const original = process.env.TZ;
    process.env.TZ = timezone;
    try {
      const form = new FormData();
      form.set("courseId", courseId);
      form.set("studentId", studentId);
      form.set("date", dateIso);
      form.set("status", "PRESENT");
      const result = await addPastAttendanceAction(undefined, form);
      expect(result).toMatchObject({ ok: true });

      const session = await prisma.classSession.findFirst({
        where: {
          courseId,
          date: new Date(`${dateIso}T00:00:00.000Z`),
        },
        include: { attendance: true },
      });
      expect(session).not.toBeNull();
      expect(
        session?.attendance.some(
          (row) => row.studentId === studentId && row.status === "PRESENT",
        ),
      ).toBe(true);
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  }

  it("backfills attendance on the requested calendar date in a negative-offset timezone", async () => {
    await backfillOnTz("2026-12-19", "America/New_York");
  });

  it("backfills attendance on the requested calendar date in a positive-offset timezone", async () => {
    await backfillOnTz("2026-12-18", "Asia/Tokyo");
  });

  it("rejects a future calendar date in a positive-offset timezone", async () => {
    const original = process.env.TZ;
    process.env.TZ = "Asia/Tokyo";
    try {
      const tomorrow = new Date(Date.now() + 2 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const form = new FormData();
      form.set("courseId", courseId);
      form.set("studentId", studentId);
      form.set("date", tomorrow);
      form.set("status", "PRESENT");

      const result = await addPastAttendanceAction(undefined, form);
      expect(result).toMatchObject({
        error: "Pick a date from today or earlier.",
      });
      expect(
        await prisma.attendance.count({
          where: {
            studentId,
            session: { date: new Date(`${tomorrow}T00:00:00.000Z`) },
          },
        }),
      ).toBe(0);
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });
});
