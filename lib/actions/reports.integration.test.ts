import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/permissions";
import {
  getCommunicationsSettings,
  updateEmailSettings,
  updateCommunicationsSettings,
} from "@/lib/settings";
import { getCelebrations } from "@/lib/db/reports";

const mocks = vi.hoisted(() => ({
  userId: "",
  permissions: [] as string[],
  failNext: false,
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: mocks.userId,
    permissions: mocks.permissions,
  }),
  getCurrentUser: async () => ({ id: mocks.userId }),
}));

vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: async () => {
        if (mocks.failNext) throw new Error("SMTP unavailable");
        return { accepted: ["ok"] };
      },
    }),
  },
}));

const { sendBirthdayWishAction } = await import("@/lib/actions/reports");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let roleId = "";
let studentId = "";
let savedEmailRows: {
  key: string;
  category: string;
  value: Prisma.InputJsonValue;
  isSecret: boolean;
}[] = [];
let savedCommunications: Awaited<
  ReturnType<typeof getCommunicationsSettings>
>;

function form(studentIdValue: string): FormData {
  const data = new FormData();
  data.set("studentId", studentIdValue);
  return data;
}

function todayBirthday(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
  );
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  savedCommunications = await getCommunicationsSettings();
  savedEmailRows = (
    await prisma.appSetting.findMany({
      where: { key: { startsWith: "email." } },
      select: { key: true, category: true, value: true, isSecret: true },
    })
  ).map((row) => ({
    ...row,
    value: row.value as Prisma.InputJsonValue,
  }));
  const role = await prisma.role.create({
    data: {
      name: `Birthday Action ${suffix}`,
      permissions: [PERMISSIONS.COMMUNICATIONS_EDIT],
      isSystem: false,
    },
  });
  roleId = role.id;
  const user = await prisma.user.create({
    data: {
      email: `birthday-${suffix}@example.test`,
      name: "Birthday Tester",
      passwordHash: "not-used",
      roleId,
    },
  });
  mocks.userId = user.id;
  mocks.permissions = [PERMISSIONS.COMMUNICATIONS_EDIT];
  const student = await prisma.student.create({
    data: {
      firstName: "Bday",
      lastName: `Kid${suffix}`,
      email: `bday-${suffix}@example.test`,
      dateOfBirth: todayBirthday(),
      status: "ACTIVE",
    },
  });
  studentId = student.id;
  await updateEmailSettings({
    smtpHost: "smtp.test.local",
    smtpUser: "sender@test.local",
  });
});

beforeEach(async () => {
  if (!hasTestDatabase) return;
  mocks.failNext = false;
  await updateCommunicationsSettings({ birthdayEmailsEnabled: true });
  await prisma.notificationLog.deleteMany({
    where: {
      assessmentId: {
        startsWith: `birthday:${studentId}:`,
      },
    },
  });
  await prisma.auditLog.deleteMany({ where: { userId: mocks.userId } });
  await prisma.student.update({
    where: { id: studentId },
    data: {
      status: "ACTIVE",
      emailOptOut: false,
      email: `bday-${suffix}@example.test`,
      dateOfBirth: todayBirthday(),
    },
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await updateCommunicationsSettings(savedCommunications);
  await prisma.appSetting.deleteMany({
    where: { key: { startsWith: "email." } },
  });
  if (savedEmailRows.length > 0) {
    await prisma.appSetting.createMany({ data: savedEmailRows });
  }
  await prisma.notificationLog.deleteMany({
    where: { assessmentId: { startsWith: `birthday:${studentId}:` } },
  });
  await prisma.auditLog.deleteMany({ where: { userId: mocks.userId } });
  await prisma.student
    .deleteMany({ where: { lastName: `Kid${suffix}` } })
    .catch(() => undefined);
  await prisma.user
    .deleteMany({ where: { id: mocks.userId } })
    .catch(() => undefined);
  await prisma.role
    .deleteMany({ where: { id: roleId } })
    .catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("sendBirthdayWishAction", () => {
  it("retries a failed send in the same log row and audits on success", async () => {
    mocks.failNext = true;
    const failed = await sendBirthdayWishAction(undefined, form(studentId));
    expect(failed && "error" in failed).toBe(true);

    const year = new Date().getFullYear();
    const dedupKey = `birthday:${studentId}:${year}`;
    const failedLogs = await prisma.notificationLog.findMany({
      where: { assessmentId: dedupKey },
    });
    expect(failedLogs).toHaveLength(1);
    expect(failedLogs[0]!.status).toBe("FAILED");

    const celebrationsWhileFailed = await getCelebrations();
    expect(
      celebrationsWhileFailed.birthdays.find(
        (row) => row.studentId === studentId,
      )?.wishSent,
    ).toBe(false);

    mocks.failNext = false;
    const retried = await sendBirthdayWishAction(undefined, form(studentId));
    expect(retried && "ok" in retried && retried.ok).toBe(true);

    const sentLogs = await prisma.notificationLog.findMany({
      where: { assessmentId: dedupKey },
    });
    expect(sentLogs).toHaveLength(1);
    expect(sentLogs[0]!.id).toBe(failedLogs[0]!.id);
    expect(sentLogs[0]!.status).toBe("SENT");
    expect(sentLogs[0]!.errorMessage).toBeNull();

    const auditRows = await prisma.auditLog.findMany({
      where: { userId: mocks.userId, action: "SEND_BIRTHDAY_WISH" },
    });
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]!.entityId).toBe(studentId);

    const celebrationsAfterSend = await getCelebrations();
    expect(
      celebrationsAfterSend.birthdays.find(
        (row) => row.studentId === studentId,
      )?.wishSent,
    ).toBe(true);

    // Dedupe: a SENT log blocks another send this year.
    const duplicate = await sendBirthdayWishAction(
      undefined,
      form(studentId),
    );
    expect(duplicate && "error" in duplicate).toBe(true);
    expect(
      await prisma.notificationLog.count({ where: { assessmentId: dedupKey } }),
    ).toBe(1);
  });

  it("rejects opted-out students and non-birthdays without logging", async () => {
    await prisma.student.update({
      where: { id: studentId },
      data: { emailOptOut: true },
    });
    const optedOut = await sendBirthdayWishAction(
      undefined,
      form(studentId),
    );
    expect(optedOut && "error" in optedOut).toBe(true);

    await prisma.student.update({
      where: { id: studentId },
      data: {
        emailOptOut: false,
        dateOfBirth: new Date(Date.UTC(2000, 0, 1)),
      },
    });
    const notToday = await sendBirthdayWishAction(
      undefined,
      form(studentId),
    );
    expect(notToday && "error" in notToday).toBe(true);

    expect(
      await prisma.notificationLog.count({
        where: { assessmentId: { startsWith: `birthday:${studentId}:` } },
      }),
    ).toBe(0);
  });

  it("honors the birthday emails toggle in both action and wishSent", async () => {
    const year = new Date().getFullYear();
    await prisma.notificationLog.create({
      data: {
        assessmentId: `birthday:${studentId}:${year}`,
        type: "BIRTHDAY",
        sentTo: `bday-${suffix}@example.test`,
        status: "SENT",
      },
    });

    await updateCommunicationsSettings({ birthdayEmailsEnabled: false });
    const disabled = await sendBirthdayWishAction(
      undefined,
      form(studentId),
    );
    expect(disabled && "error" in disabled).toBe(true);

    const celebrations = await getCelebrations();
    expect(
      celebrations.birthdays.find((row) => row.studentId === studentId)
        ?.wishSent,
    ).toBe(false);
  });
});
