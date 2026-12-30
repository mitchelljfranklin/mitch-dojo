import { prisma } from "@/lib/prisma";
import {
  getAuditRetention,
  getEmailLogRetention,
  getMembershipsSettings,
} from "@/lib/settings";
import { storage } from "@/lib/storage";
import { findOrphanFileKeys } from "@/lib/storage/orphan-sweep";
import { ensureUpcomingSessions } from "@/lib/db/sessions";
import {
  generateDueInvoices,
  resumeDueEnrollments,
} from "@/lib/db/memberships";
import { processCampaigns } from "@/lib/db/campaigns";
import { runReminderJobs } from "@/lib/cron/reminders";

export type ScheduledJobsResult = {
  prunedAudit?: number;
  prunedResetTokens?: number;
  prunedEmails?: number;
  prunedFiles?: number;
  prunedFileKeys?: string[];
  generatedInvoices?: number;
  skippedInvoices?: number;
  resumedEnrollments?: number;
  campaignsSent?: number;
  generatedSessions?: number;
  classRemindersSent?: number;
  paymentRemindersSent?: number;
  birthdayEmailsSent?: number;
  trialFollowUpsSent?: number;
  agreementRemindersSent?: number;
  verificationRemindersSent?: number;
  prunedPortalTokens?: number;
  prunedLearnerTokens?: number;
  prunedLearnerInvites?: number;
};

export async function pruneEmailLogs(
  now: Date,
  retentionDays: number,
): Promise<number> {
  if (retentionDays <= 0) return 0;
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - retentionDays);
  const { count } = await prisma.notificationLog.deleteMany({
    where: { sentAt: { lt: cutoff }, assessmentId: null },
  });
  return count;
}

// Runs every scheduled job once: log pruning, the orphaned-file sweep,
// recurring invoice generation, and reminder emails. All idempotent —
// calling this more often than needed is always safe.
export async function runScheduledJobs(
  clockNow: Date = new Date(),
): Promise<ScheduledJobsResult> {
  const now = clockNow;
  const result: ScheduledJobsResult = {};

  // --- audit log pruning ---
  const retentionDays = await getAuditRetention();
  if (retentionDays > 0) {
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - retentionDays);
    const { count } = await prisma.auditLog.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
    if (count > 0) {
      result.prunedAudit = count;
    }
  }

  // --- consumed/expired password reset token pruning ---
  const resetCutoff = new Date(now);
  resetCutoff.setDate(resetCutoff.getDate() - 7);
  const { count: prunedResetTokens } =
    await prisma.passwordResetToken.deleteMany({
      where: { createdAt: { lt: resetCutoff } },
    });
  if (prunedResetTokens > 0) {
    result.prunedResetTokens = prunedResetTokens;
  }

  // --- expired portal token pruning ---
  const { count: prunedPortalTokens } = await prisma.portalToken.deleteMany({
    where: { expiresAt: { lt: now } },
  });
  if (prunedPortalTokens > 0) {
    result.prunedPortalTokens = prunedPortalTokens;
  }

  // --- expired learner invites and one-time tokens ---
  const { count: prunedLearnerInvites } = await prisma.learnerInvite.deleteMany(
    {
      where: { acceptedAt: null, expiresAt: { lt: now } },
    },
  );
  if (prunedLearnerInvites > 0) {
    result.prunedLearnerInvites = prunedLearnerInvites;
  }

  const [signInTokens, resetTokens] = await Promise.all([
    prisma.learnerSignInToken.deleteMany({
      where: { OR: [{ usedAt: { not: null } }, { expiresAt: { lt: now } }] },
    }),
    prisma.learnerPasswordResetToken.deleteMany({
      where: { OR: [{ usedAt: { not: null } }, { expiresAt: { lt: now } }] },
    }),
  ]);
  const prunedLearnerTokens = signInTokens.count + resetTokens.count;
  if (prunedLearnerTokens > 0) {
    result.prunedLearnerTokens = prunedLearnerTokens;
  }

  // --- email log pruning ---
  const emailLogRetentionDays = await getEmailLogRetention();
  const prunedEmails = await pruneEmailLogs(now, emailLogRetentionDays);
  if (prunedEmails > 0) {
    result.prunedEmails = prunedEmails;
  }

  // --- orphaned file sweep ---
  // Every storage writer must be reflected here (AGENTS.md storage-writer
  // rule): brand logos (primary + dark variant), student photos, student
  // attachments, trainer-verification documents, and learning images.
  try {
    const [
      storedFiles,
      appearance,
      darkAppearance,
      students,
      attachments,
      trainerVerifications,
      learningAssets,
    ] = await Promise.all([
      storage.list(),
      prisma.appSetting.findUnique({ where: { key: "appearance.logoKey" } }),
      prisma.appSetting.findUnique({
        where: { key: "appearance.logoDarkKey" },
      }),
      prisma.student.findMany({ select: { photoKey: true } }),
      prisma.attachment.findMany({ select: { storageKey: true } }),
      prisma.trainerVerification.findMany({ select: { documentKey: true } }),
      prisma.learningAsset.findMany({ select: { storageKey: true } }),
    ]);
    const referencedKeys = new Set<string>();
    const logoKey = appearance?.value;
    if (typeof logoKey === "string" && logoKey.length > 0) {
      referencedKeys.add(logoKey);
    }
    const logoDarkKey = darkAppearance?.value;
    if (typeof logoDarkKey === "string" && logoDarkKey.length > 0) {
      referencedKeys.add(logoDarkKey);
    }
    for (const student of students) {
      if (student.photoKey) referencedKeys.add(student.photoKey);
    }
    for (const attachment of attachments) {
      referencedKeys.add(attachment.storageKey);
    }
    for (const verification of trainerVerifications) {
      if (verification.documentKey)
        referencedKeys.add(verification.documentKey);
    }
    for (const asset of learningAssets) {
      referencedKeys.add(asset.storageKey);
    }
    const orphanKeys = findOrphanFileKeys({ storedFiles, referencedKeys, now });
    const deletedFileKeys: string[] = [];
    for (const key of orphanKeys) {
      try {
        await storage.delete(key);
        deletedFileKeys.push(key);
      } catch {
        // Best-effort; will be retried on the next run.
      }
    }
    if (deletedFileKeys.length > 0) {
      result.prunedFiles = deletedFileKeys.length;
      result.prunedFileKeys = deletedFileKeys;
      // Attributability: log every removal with its key so incidents can be
      // reconstructed from server logs alone.
      console.log(
        `[cron] orphan sweep removed ${deletedFileKeys.length} file(s): ${deletedFileKeys.join(", ")}`,
      );
    }
  } catch (error: unknown) {
    console.error(
      "[cron] orphan file sweep failed; continuing scheduled jobs:",
      error instanceof Error ? error.message : String(error),
    );
  }

  // --- session generation ---
  // Keep the next two weeks of ClassSession rows present even when nobody
  // opens the schedule or a course page (e.g. a dojo that only uses the
  // check-in kiosk). Idempotent: repeated ticks create nothing new.
  const generatedSessions = await ensureUpcomingSessions(now);
  if (generatedSessions > 0) {
    result.generatedSessions = generatedSessions;
    console.log(`[cron] generated ${generatedSessions} class session(s)`);
  }

  // Auto-resume membership holds whose scheduled date has arrived, before
  // invoice generation so a resumed enrollment can bill in the same tick.
  const resumedEnrollments = await resumeDueEnrollments(now);
  if (resumedEnrollments > 0) {
    result.resumedEnrollments = resumedEnrollments;
    console.log(`[cron] resumed ${resumedEnrollments} paused enrollment(s)`);
  }

  // --- recurring invoice generation ---
  // Idempotent: advancing nextInvoiceDate past "today" after generating means
  // a repeated tick generates nothing new. The cycle date itself is the
  // invoice's issue date. Runs outside any user session, so audit attribution
  // is not applicable here.
  const membershipsSettings = await getMembershipsSettings();
  if (membershipsSettings.autoGenerateInvoices) {
    const { generated, skipped } = await generateDueInvoices(
      now,
      membershipsSettings.invoiceDueDays,
    );
    if (generated > 0) {
      result.generatedInvoices = generated;
    }
    if (skipped > 0) {
      result.skippedInvoices = skipped;
    }
    if (generated > 0 || skipped > 0) {
      console.log(
        `[cron] generated ${generated} recurring invoice(s)` +
          (skipped > 0
            ? `, skipped ${skipped} cycle(s) — attendance-gated plans without trained sessions`
            : ""),
      );
    }
  }

  // --- reminder emails ---
  // Class, payment, and birthday reminders. Each send is deduplicated via a
  // NotificationLog key so a repeated tick (or a restart) never re-sends.
  const reminders = await runReminderJobs(now);
  if (reminders.classRemindersSent > 0) {
    result.classRemindersSent = reminders.classRemindersSent;
    console.log(
      `[cron] sent ${reminders.classRemindersSent} class reminder(s)`,
    );
  }
  if (reminders.paymentRemindersSent > 0) {
    result.paymentRemindersSent = reminders.paymentRemindersSent;
    console.log(
      `[cron] sent ${reminders.paymentRemindersSent} payment reminder(s)`,
    );
  }
  if (reminders.birthdayEmailsSent > 0) {
    result.birthdayEmailsSent = reminders.birthdayEmailsSent;
    console.log(
      `[cron] sent ${reminders.birthdayEmailsSent} birthday email(s)`,
    );
  }
  if (reminders.trialFollowUpsSent > 0) {
    result.trialFollowUpsSent = reminders.trialFollowUpsSent;
    console.log(
      `[cron] sent ${reminders.trialFollowUpsSent} trial follow-up(s)`,
    );
  }
  if (reminders.agreementRemindersSent > 0) {
    result.agreementRemindersSent = reminders.agreementRemindersSent;
    console.log(
      `[cron] sent ${reminders.agreementRemindersSent} agreement reminder(s)`,
    );
  }
  if (reminders.verificationRemindersSent > 0) {
    result.verificationRemindersSent = reminders.verificationRemindersSent;
    console.log(
      `[cron] sent ${reminders.verificationRemindersSent} verification reminder(s)`,
    );
  }

  // --- queued email campaigns ---
  // Drained in batches here rather than in the request that queued them, so a
  // large list can't time out a server action.
  const campaignsSent = await processCampaigns();
  if (campaignsSent > 0) {
    result.campaignsSent = campaignsSent;
    console.log(`[cron] sent ${campaignsSent} campaign email(s)`);
  }

  await prisma.appSetting.upsert({
    where: { key: "cron.lastRun" },
    update: { value: now.toISOString() },
    create: { key: "cron.lastRun", value: now.toISOString(), category: "cron" },
  });

  return result;
}
