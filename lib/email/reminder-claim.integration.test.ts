import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { claimReminderSend } from "@/lib/email/reminder-claim";

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let studentId = "";
let staffUserId = "";
let roleId = "";
const keyPrefix = `claim-test:${suffix}:`;

async function updateLatestLog(key: string, status: "FAILED" | "SENT") {
  const log = await prisma.notificationLog.findFirst({
    where: { assessmentId: key },
    orderBy: { sentAt: "desc" },
  });
  await prisma.notificationLog.update({
    where: { id: log!.id },
    data: { status, errorMessage: status === "FAILED" ? "seeded" : null },
  });
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const student = await prisma.student.create({
    data: {
      firstName: "Claim",
      lastName: `Tester${suffix}`,
      email: `claim-${suffix}@example.test`,
      status: "ACTIVE",
    },
    select: { id: true },
  });
  studentId = student.id;
  const role = await prisma.role.create({
    data: { name: `Claim Role ${suffix}`, permissions: [] },
    select: { id: true },
  });
  roleId = role.id;
  const staff = await prisma.user.create({
    data: {
      name: "Claim Staff",
      email: `claim-staff-${suffix}@example.test`,
      passwordHash: "",
      roleId,
    },
    select: { id: true },
  });
  staffUserId = staff.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.notificationLog.deleteMany({
    where: { assessmentId: { startsWith: keyPrefix } },
  });
  await prisma.student
    .deleteMany({ where: { id: studentId } })
    .catch(() => undefined);
  await prisma.user
    .deleteMany({ where: { id: staffUserId } })
    .catch(() => undefined);
  await prisma.role
    .deleteMany({ where: { id: roleId } })
    .catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("claimReminderSend", () => {
  it("lets only one concurrent claim win and blocks after SENT", async () => {
    const dedupKey = `${keyPrefix}concurrent`;
    const input = {
      dedupKey,
      resourceKind: "student" as const,
      resourceId: studentId,
      emailType: "BIRTHDAY" as const,
      recipient: `claim-${suffix}@example.test`,
      mode: "manual" as const,
    };
    const results = await Promise.all([
      claimReminderSend(input),
      claimReminderSend(input),
    ]);
    const outcomes = results.map((result) => result.outcome).sort();
    expect(outcomes).toEqual(["claimed", "in_flight"]);
    expect(
      await prisma.notificationLog.count({ where: { assessmentId: dedupKey } }),
    ).toBe(1);

    await updateLatestLog(dedupKey, "SENT");
    const afterSent = await claimReminderSend(input);
    expect(afterSent.outcome).toBe("already_sent");
  });

  it("reclaims a stale SENDING claim without consuming the cron retry budget", async () => {
    const staleKey = `${keyPrefix}stale`;
    const now = new Date();
    const stale = await prisma.notificationLog.create({
      data: {
        assessmentId: staleKey,
        type: "PAYMENTREMINDER",
        sentTo: `old-${suffix}@example.test`,
        subject: "Old subject",
        sentById: staffUserId,
        status: "SENDING",
        sentAt: new Date(now.getTime() - 10 * 60_000),
      },
    });
    const staleClaim = await claimReminderSend({
      dedupKey: staleKey,
      resourceKind: "student",
      resourceId: studentId,
      emailType: "PAYMENTREMINDER",
      recipient: `claim-${suffix}@example.test`,
      mode: "cron",
      maxAttempts: 1,
      now,
    });
    expect(staleClaim).toEqual({ outcome: "claimed", logId: stale.id });
    const reclaimed = await prisma.notificationLog.findUnique({
      where: { id: stale.id },
    });
    expect(reclaimed?.status).toBe("SENDING");
    expect(reclaimed?.sentAt.getTime()).toBe(now.getTime());
    expect(reclaimed?.sentTo).toBe(`claim-${suffix}@example.test`);
    expect(reclaimed?.subject).toBeNull();
    expect(reclaimed?.sentById).toBeNull();

    const freshKey = `${keyPrefix}fresh`;
    await prisma.notificationLog.create({
      data: {
        assessmentId: freshKey,
        type: "PAYMENTREMINDER",
        sentTo: `fresh-${suffix}@example.test`,
        status: "SENDING",
        sentAt: new Date(now.getTime() - 10_000),
      },
    });
    const freshClaim = await claimReminderSend({
      dedupKey: freshKey,
      resourceKind: "student",
      resourceId: studentId,
      emailType: "PAYMENTREMINDER",
      recipient: `claim-${suffix}@example.test`,
      mode: "cron",
      maxAttempts: 1,
      now,
    });
    expect(freshClaim.outcome).toBe("in_flight");
  });

  it("bounds cron attempts and reuses a failed row for manual retries", async () => {
    const cronKey = `${keyPrefix}cron`;
    const cronInput = {
      dedupKey: cronKey,
      resourceKind: "student" as const,
      resourceId: studentId,
      emailType: "AGREEMENTREMINDER" as const,
      recipient: `claim-${suffix}@example.test`,
      mode: "cron" as const,
      maxAttempts: 2,
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      const claim = await claimReminderSend(cronInput);
      expect(claim.outcome).toBe("claimed");
      expect(
        await prisma.notificationLog.count({
          where: { assessmentId: cronKey },
        }),
      ).toBe(attempt + 1);
      await updateLatestLog(cronKey, "FAILED");
    }
    const exhausted = await claimReminderSend(cronInput);
    expect(exhausted.outcome).toBe("max_attempts");

    const manualKey = `${keyPrefix}manual`;
    const manualInput = {
      dedupKey: manualKey,
      resourceKind: "student" as const,
      resourceId: studentId,
      emailType: "BIRTHDAY" as const,
      recipient: `claim-${suffix}@example.test`,
      mode: "manual" as const,
      reuseFailedRow: true,
    };
    const first = await claimReminderSend(manualInput);
    expect(first.outcome).toBe("claimed");
    await updateLatestLog(manualKey, "FAILED");
    const retry = await claimReminderSend(manualInput);
    expect(retry.outcome).toBe("claimed");
    expect(retry.logId).toBe(first.logId);
    expect(
      await prisma.notificationLog.count({
        where: { assessmentId: manualKey },
      }),
    ).toBe(1);
  });
});
