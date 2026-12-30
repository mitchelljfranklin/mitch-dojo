import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createTrainer, deleteTrainer } from "@/lib/db/trainers";
import { sendVerificationReminders } from "@/lib/cron/reminders";
import { updateCommunicationsSettings } from "@/lib/settings";
import {
  createVerificationType,
  deleteTrainerVerification,
  deleteVerificationType,
  getTrainerVerificationView,
  getVerificationBadges,
  getVerificationSummaries,
  listVerificationTypes,
  saveTrainerVerification,
  setVerificationTypeActive,
  updateVerificationType,
  verificationStatus,
} from "@/lib/db/verifications";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let trainerId: string;
let typeId: string;

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const trainer = await createTrainer({
    name: `Verify Sensei ${suffix}`,
    email: null,
    phone: null,
    bio: null,
    isActive: true,
    userId: null,
  });
  trainerId = trainer.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.trainerVerification
    .deleteMany({ where: { trainerId } })
    .catch(() => undefined);
  if (trainerId) await deleteTrainer(trainerId).catch(() => undefined);
  await prisma.verificationType
    .deleteMany({ where: { name: { contains: suffix } } })
    .catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("verificationStatus", () => {
  it("derives status from the expiry date", () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    expect(verificationStatus(null, now)).toBe("VALID");
    expect(verificationStatus(new Date("2027-01-01T00:00:00.000Z"), now)).toBe(
      "VALID",
    );
    expect(
      verificationStatus(new Date("2026-07-01T00:00:00.000Z"), now, 60),
    ).toBe("EXPIRING");
    expect(verificationStatus(new Date("2026-01-01T00:00:00.000Z"), now)).toBe(
      "EXPIRED",
    );
  });
});

describe.skipIf(!hasTestDatabase)("verification types", () => {
  it("creates, updates, disables, and guards deletion", async () => {
    const created = await createVerificationType({
      name: `Blue Card ${suffix}`,
      description: "Working with children",
      required: true,
      requiresExpiry: true,
      defaultValidityMonths: 36,
      isActive: true,
    });
    typeId = created.id;

    let types = await listVerificationTypes(true);
    expect(types.find((type) => type.id === typeId)?.name).toBe(
      `Blue Card ${suffix}`,
    );

    await updateVerificationType(typeId, {
      name: `Blue Card ${suffix}`,
      description: null,
      required: true,
      requiresExpiry: true,
      defaultValidityMonths: 24,
      isActive: true,
    });
    types = await listVerificationTypes();
    expect(
      types.find((type) => type.id === typeId)?.defaultValidityMonths,
    ).toBe(24);

    // A record blocks deletion.
    await saveTrainerVerification({
      trainerId,
      typeId,
      referenceNumber: "BC-1",
      issuedAt: daysFromNow(-30),
      expiresAt: daysFromNow(365),
      notes: null,
      recordedById: null,
    });
    await expect(deleteVerificationType(typeId)).rejects.toThrow();

    await setVerificationTypeActive(typeId, false);
    expect(
      (await listVerificationTypes(true)).some((type) => type.id === typeId),
    ).toBe(false);
    await setVerificationTypeActive(typeId, true);
  });
});

describe.skipIf(!hasTestDatabase)("trainer verification records", () => {
  it("records, views, and removes a verification", async () => {
    const view = await getTrainerVerificationView(trainerId);
    const row = view.rows.find((entry) => entry.typeId === typeId);
    expect(row).toBeDefined();
    expect(row!.recordId).not.toBeNull();
    expect(row!.status).toBe("VALID");
    expect(row!.referenceNumber).toBe("BC-1");

    // Expire it and confirm the summary reflects it.
    await saveTrainerVerification({
      trainerId,
      typeId,
      referenceNumber: "BC-1",
      issuedAt: daysFromNow(-400),
      expiresAt: daysFromNow(-10),
      notes: null,
      recordedById: null,
    });
    const expired = await getTrainerVerificationView(trainerId);
    expect(expired.rows.find((entry) => entry.typeId === typeId)?.status).toBe(
      "EXPIRED",
    );
    expect(expired.summary.expired).toBe(1);

    const summaries = await getVerificationSummaries();
    expect(summaries.get(trainerId)?.expired).toBeGreaterThanOrEqual(1);

    // Missing required type shows in the summary.
    const requiredType = await createVerificationType({
      name: `Required Only ${suffix}`,
      description: null,
      required: true,
      requiresExpiry: false,
      defaultValidityMonths: null,
      isActive: true,
    });
    const withMissing = await getVerificationSummaries();
    expect(withMissing.get(trainerId)?.missing).toBeGreaterThanOrEqual(1);

    const record = await prisma.trainerVerification.findUnique({
      where: { trainerId_typeId: { trainerId, typeId } },
    });
    const removed = await deleteTrainerVerification(record!.id);
    expect(removed.documentKey).toBeNull();
    expect(
      await prisma.trainerVerification.findUnique({
        where: { trainerId_typeId: { trainerId, typeId } },
      }),
    ).toBeNull();

    await deleteVerificationType(requiredType.id);
  });
});

describe.skipIf(!hasTestDatabase)("verification readiness filtering", () => {
  it("counts only active required types and keeps active-type chips", async () => {
    const requiredType = await createVerificationType({
      name: `Readiness Required ${suffix}`,
      description: null,
      required: true,
      requiresExpiry: true,
      defaultValidityMonths: null,
      isActive: true,
    });
    const optionalType = await createVerificationType({
      name: `Readiness Optional ${suffix}`,
      description: null,
      required: false,
      requiresExpiry: true,
      defaultValidityMonths: null,
      isActive: true,
    });
    const disabledType = await createVerificationType({
      name: `Readiness Disabled ${suffix}`,
      description: null,
      required: true,
      requiresExpiry: true,
      defaultValidityMonths: null,
      isActive: true,
    });
    const requiredRecord = await saveTrainerVerification({
      trainerId,
      typeId: requiredType.id,
      referenceNumber: null,
      issuedAt: daysFromNow(-400),
      expiresAt: daysFromNow(-10),
      notes: null,
      recordedById: null,
    });
    const optionalRecord = await saveTrainerVerification({
      trainerId,
      typeId: optionalType.id,
      referenceNumber: null,
      issuedAt: daysFromNow(-400),
      expiresAt: daysFromNow(-5),
      notes: null,
      recordedById: null,
    });
    const disabledRecord = await saveTrainerVerification({
      trainerId,
      typeId: disabledType.id,
      referenceNumber: null,
      issuedAt: daysFromNow(-400),
      expiresAt: daysFromNow(-5),
      notes: null,
      recordedById: null,
    });
    await setVerificationTypeActive(disabledType.id, false);
    try {
      const summaries = await getVerificationSummaries(
        undefined,
        daysFromNow(0),
      );
      const summary = summaries.get(trainerId);
      expect(summary?.expired).toBe(1);
      expect(summary?.expiring).toBe(0);

      const badges = await getVerificationBadges(undefined, daysFromNow(0));
      const trainerBadges = badges.get(trainerId) ?? [];
      expect(
        trainerBadges.find((badge) => badge.typeId === optionalType.id)?.status,
      ).toBe("EXPIRED");
      expect(
        trainerBadges.some((badge) => badge.typeId === disabledType.id),
      ).toBe(false);

      const view = await getTrainerVerificationView(
        trainerId,
        undefined,
        daysFromNow(0),
      );
      expect(view.rows.some((row) => row.typeId === optionalType.id)).toBe(
        true,
      );
      expect(view.summary.expired).toBe(1);
    } finally {
      await deleteTrainerVerification(requiredRecord.id);
      await deleteTrainerVerification(optionalRecord.id);
      await deleteTrainerVerification(disabledRecord.id);
      await deleteVerificationType(requiredType.id);
      await deleteVerificationType(optionalType.id);
      await deleteVerificationType(disabledType.id);
    }
  });

  it("keeps inactive trainers out of readiness while still summarising them", async () => {
    const inactive = await createTrainer({
      name: `Inactive Sensei ${suffix}`,
      email: null,
      phone: null,
      bio: null,
      isActive: false,
      userId: null,
    });
    try {
      const summaries = await getVerificationSummaries();
      expect(summaries.has(inactive.id)).toBe(true);
      const badges = await getVerificationBadges();
      expect(badges.has(inactive.id)).toBe(true);
    } finally {
      await deleteTrainer(inactive.id).catch(() => undefined);
    }
  });
});

describe.skipIf(!hasTestDatabase)("verification reminders", () => {
  it("reminds weekly, re-arms next week, and falls back to staff recipients", async () => {
    await prisma.trainer.update({
      where: { id: trainerId },
      data: { email: `sensei-${suffix}@example.test`, isActive: true },
    });
    await saveTrainerVerification({
      trainerId,
      typeId,
      referenceNumber: "BC-1",
      issuedAt: daysFromNow(-300),
      expiresAt: daysFromNow(10),
      notes: null,
      recordedById: null,
    });
    await prisma.notificationLog.deleteMany({
      where: { assessmentId: { startsWith: "verification-reminder:" } },
    });

    const now = new Date();
    const bucket = Math.floor(now.getTime() / (7 * 86_400_000));
    await sendVerificationReminders(now);

    const record = await prisma.trainerVerification.findUnique({
      where: { trainerId_typeId: { trainerId, typeId } },
    });
    const expiry = record!.expiresAt!.toISOString().slice(0, 10);
    const trainerEmail = `sensei-${suffix}@example.test`;
    const key = `verification-reminder:${record!.id}:${expiry}:${bucket}:${trainerEmail}`;
    expect(
      (
        await prisma.notificationLog.findMany({
          where: { assessmentId: key },
        })
      ).length,
    ).toBe(1);

    // Same week: dedup holds.
    await sendVerificationReminders(now);
    expect(
      (
        await prisma.notificationLog.findMany({
          where: { assessmentId: key },
        })
      ).length,
    ).toBe(1);

    // Next week: a new bucket re-arms the reminder.
    const nextWeek = new Date(now.getTime() + 7 * 86_400_000);
    const nextBucket = Math.floor(nextWeek.getTime() / (7 * 86_400_000));
    await sendVerificationReminders(nextWeek);
    const nextKey = `verification-reminder:${record!.id}:${expiry}:${nextBucket}:${trainerEmail}`;
    expect(
      (
        await prisma.notificationLog.findMany({
          where: { assessmentId: nextKey },
        })
      ).length,
    ).toBe(1);

    // No trainer email → fall back to the configured staff recipients.
    await updateCommunicationsSettings({
      verificationReminderRecipients: [`office-${suffix}@example.test`],
    });
    await prisma.trainer.update({
      where: { id: trainerId },
      data: { email: null },
    });
    await prisma.notificationLog.deleteMany({
      where: { assessmentId: { startsWith: "verification-reminder:" } },
    });
    await sendVerificationReminders(now);
    const fallbackKey = `verification-reminder:${record!.id}:${expiry}:${bucket}:office-${suffix}@example.test`;
    expect(
      (
        await prisma.notificationLog.findMany({
          where: { assessmentId: fallbackKey },
        })
      ).length,
    ).toBe(1);

    await prisma.notificationLog.deleteMany({
      where: { assessmentId: { startsWith: "verification-reminder:" } },
    });
    await updateCommunicationsSettings({ verificationReminderRecipients: [] });
  });

  it("skips reminders for disabled verification types", async () => {
    await updateCommunicationsSettings({
      verificationRemindersEnabled: true,
      verificationReminderRecipients: [],
    });
    await prisma.trainer.update({
      where: { id: trainerId },
      data: { email: `retired-${suffix}@example.test`, isActive: true },
    });
    const retiredType = await createVerificationType({
      name: `Retired ${suffix}`,
      description: null,
      required: false,
      requiresExpiry: true,
      defaultValidityMonths: 12,
      isActive: true,
    });
    await saveTrainerVerification({
      trainerId,
      typeId: retiredType.id,
      referenceNumber: "RET-1",
      issuedAt: daysFromNow(-300),
      expiresAt: daysFromNow(5),
      notes: null,
      recordedById: null,
    });
    await setVerificationTypeActive(retiredType.id, false);
    try {
      const record = await prisma.trainerVerification.findUniqueOrThrow({
        where: {
          trainerId_typeId: { trainerId, typeId: retiredType.id },
        },
      });
      const activeRecord = await prisma.trainerVerification.findUniqueOrThrow({
        where: { trainerId_typeId: { trainerId, typeId } },
      });
      const now = new Date();
      const bucket = Math.floor(now.getTime() / (7 * 86_400_000));
      const recipient = `retired-${suffix}@example.test`;
      const key = `verification-reminder:${record.id}:${record.expiresAt!.toISOString().slice(0, 10)}:${bucket}:${recipient}`;
      const activeKey = `verification-reminder:${activeRecord.id}:${activeRecord.expiresAt!.toISOString().slice(0, 10)}:${bucket}:${recipient}`;
      await prisma.notificationLog.deleteMany({
        where: { assessmentId: { startsWith: "verification-reminder:" } },
      });

      await sendVerificationReminders(now);

      expect(
        await prisma.notificationLog.count({
          where: { assessmentId: activeKey },
        }),
      ).toBe(1);
      expect(
        await prisma.notificationLog.count({ where: { assessmentId: key } }),
      ).toBe(0);
    } finally {
      await prisma.notificationLog.deleteMany({
        where: { assessmentId: { startsWith: "verification-reminder:" } },
      });
      await prisma.trainer.update({
        where: { id: trainerId },
        data: { email: null },
      });
      await deleteTrainerVerification(
        (
          await prisma.trainerVerification.findUnique({
            where: {
              trainerId_typeId: { trainerId, typeId: retiredType.id },
            },
            select: { id: true },
          })
        )?.id ?? "",
      ).catch(() => undefined);
      await deleteVerificationType(retiredType.id).catch(() => undefined);
    }
  });
});
