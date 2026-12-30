import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { pruneEmailLogs } from "./run-jobs";

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);
const createdIds: string[] = [];

async function createLog(input: {
  assessmentId: string | null;
  sentAt: Date;
}): Promise<string> {
  const row = await prisma.notificationLog.create({
    data: {
      type: "CLASSREMINDER",
      sentTo: `prune-${suffix}@example.test`,
      subject: `prune-${suffix}-${createdIds.length}`,
      status: "SENT",
      assessmentId: input.assessmentId,
      sentAt: input.sentAt,
    },
    select: { id: true },
  });
  createdIds.push(row.id);
  return row.id;
}

afterAll(async () => {
  if (!hasTestDatabase) return;
  if (createdIds.length > 0) {
    await prisma.notificationLog.deleteMany({
      where: { id: { in: createdIds } },
    });
  }
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("email log pruning", () => {
  it("prunes old non-dedupe rows while retaining dedupe markers", async () => {
    const now = new Date("2026-12-30T12:00:00.000Z");
    const oldDate = new Date("2026-11-01T12:00:00.000Z");
    const recentDate = new Date("2026-12-29T12:00:00.000Z");
    const oldPlainId = await createLog({
      assessmentId: null,
      sentAt: oldDate,
    });
    const oldDedupeId = await createLog({
      assessmentId: `class-reminder:${suffix}`,
      sentAt: oldDate,
    });
    const recentPlainId = await createLog({
      assessmentId: null,
      sentAt: recentDate,
    });

    const count = await pruneEmailLogs(now, 14);

    expect(count).toBe(1);
    expect(
      await prisma.notificationLog.findUnique({ where: { id: oldPlainId } }),
    ).toBeNull();
    expect(
      await prisma.notificationLog.findUnique({ where: { id: oldDedupeId } }),
    ).not.toBeNull();
    expect(
      await prisma.notificationLog.findUnique({
        where: { id: recentPlainId },
      }),
    ).not.toBeNull();
  });

  it("does nothing when retention is disabled", async () => {
    const oldPlainId = await createLog({
      assessmentId: null,
      sentAt: new Date("2020-01-01T00:00:00.000Z"),
    });

    expect(await pruneEmailLogs(new Date("2026-12-30T12:00:00.000Z"), 0)).toBe(
      0,
    );
    expect(
      await prisma.notificationLog.findUnique({ where: { id: oldPlainId } }),
    ).not.toBeNull();
  });
});
