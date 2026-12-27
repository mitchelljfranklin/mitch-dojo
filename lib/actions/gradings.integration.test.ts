import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  userId: "",
  redirect: vi.fn((url: string) => {
    const error = new Error("NEXT_REDIRECT") as Error & { digest: string };
    error.digest = url;
    throw error;
  }),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: mocks.userId,
    permissions: [PERMISSIONS.BELTS_EDIT],
  }),
  getCurrentUser: async () => ({ id: mocks.userId }),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

const {
  bulkMarkGradingAbsentAction,
  recordGradingOutcomeAction,
  sendGradingInvitesAction,
} = await import("@/lib/actions/gradings");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let roleId = "";
let disciplineId = "";
let studentId = "";
let whiteBeltId = "";
let openEventId = "";
let closedEventId = "";

async function redirectUrl(action: () => Promise<void>): Promise<string> {
  try {
    await action();
  } catch (error: unknown) {
    if (error instanceof Error && "digest" in error) {
      return String((error as Error & { digest: string }).digest);
    }
    throw error;
  }
  return "";
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const role = await prisma.role.create({
    data: {
      name: `Grading Action ${suffix}`,
      permissions: [PERMISSIONS.BELTS_EDIT],
      isSystem: false,
    },
  });
  roleId = role.id;
  const user = await prisma.user.create({
    data: {
      email: `grading-action-${suffix}@example.test`,
      name: "Grading Action Tester",
      passwordHash: "not-used",
      roleId,
    },
  });
  mocks.userId = user.id;
  const discipline = await prisma.discipline.create({
    data: { name: `Grading Action Disc ${suffix}` },
  });
  disciplineId = discipline.id;
  const white = await prisma.beltRangeEntry.create({
    data: {
      disciplineId,
      name: "White",
      colorHex: "#FFFFFF",
      order: 0,
      requiredTrainings: 0,
    },
  });
  whiteBeltId = white.id;
  const student = await prisma.student.create({
    data: {
      firstName: "Grading",
      lastName: `Action${suffix}`,
      status: "ACTIVE",
      email: `grading-student-${suffix}@example.test`,
      disciplines: { create: { disciplineId } },
    },
  });
  studentId = student.id;
  const openEvent = await prisma.gradingEvent.create({
    data: {
      disciplineId,
      name: `Open ${suffix}`,
      date: new Date("2026-12-20T00:00:00.000Z"),
      students: {
        create: [
          {
            studentId,
            targetBeltRangeEntryId: whiteBeltId,
            outcome: "PENDING",
          },
        ],
      },
    },
  });
  openEventId = openEvent.id;
  const closedEvent = await prisma.gradingEvent.create({
    data: {
      disciplineId,
      name: `Closed ${suffix}`,
      date: new Date("2026-12-21T00:00:00.000Z"),
      status: "CLOSED",
      students: {
        create: [
          {
            studentId,
            targetBeltRangeEntryId: whiteBeltId,
            outcome: "PENDING",
          },
        ],
      },
    },
  });
  closedEventId = closedEvent.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.gradingEvent.deleteMany({ where: { disciplineId } });
  await prisma.notificationLog.deleteMany({
    where: {
      assessmentId: {
        in: [
          `grading-invite:${openEventId}:${studentId}`,
          `grading-invite:${closedEventId}:${studentId}`,
        ],
      },
    },
  });
  await prisma.student
    .deleteMany({ where: { lastName: `Action${suffix}` } })
    .catch(() => undefined);
  await prisma.beltRangeEntry.deleteMany({ where: { disciplineId } });
  await prisma.discipline
    .deleteMany({ where: { id: disciplineId } })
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

describe.skipIf(!hasTestDatabase)("grading actions", () => {
  it("audits single Absent and Reset outcomes", async () => {
    const absent = new FormData();
    absent.set("eventId", openEventId);
    absent.set("studentId", studentId);
    absent.set("outcome", "ABSENT");
    await recordGradingOutcomeAction(absent);
    const reset = new FormData();
    reset.set("eventId", openEventId);
    reset.set("studentId", studentId);
    reset.set("outcome", "PENDING");
    await recordGradingOutcomeAction(reset);

    const audits = await prisma.auditLog.findMany({
      where: { userId: mocks.userId, action: "UPDATE_GRADING_EVENT" },
      orderBy: { createdAt: "asc" },
    });
    const outcomes = audits.map((row) => {
      const meta = row.meta as { outcome?: string } | null;
      return meta?.outcome;
    });
    expect(outcomes).toContain("ABSENT");
    expect(outcomes).toContain("PENDING");
  });

  it("maps bulk-absent errors to closed or missing", async () => {
    const closed = new FormData();
    closed.set("eventId", closedEventId);
    closed.set("disciplineId", disciplineId);
    closed.append("studentIds", studentId);
    expect(
      await redirectUrl(() => bulkMarkGradingAbsentAction(closed)),
    ).toContain("?bulkError=closed");

    const missing = new FormData();
    missing.set("eventId", "missing-event");
    missing.set("disciplineId", disciplineId);
    missing.append("studentIds", studentId);
    expect(
      await redirectUrl(() => bulkMarkGradingAbsentAction(missing)),
    ).toContain("?bulkError=missing");
  });

  it("refuses to send invitations for a closed event", async () => {
    const form = new FormData();
    form.set("eventId", closedEventId);
    form.set("disciplineId", disciplineId);
    expect(await redirectUrl(() => sendGradingInvitesAction(form))).toContain(
      "?inviteError=closed",
    );
    expect(
      await prisma.notificationLog.count({
        where: {
          assessmentId: `grading-invite:${closedEventId}:${studentId}`,
        },
      }),
    ).toBe(0);
  });
});
