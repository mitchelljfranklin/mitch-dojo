import type { Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { sendBulkEmail } from "@/lib/email/mailer";
import { computeInvoiceFinancials, startOfToday } from "@/lib/db/memberships";
import { getOrganizationSettings } from "@/lib/settings";
import {
  renderCampaignTokensForEmail,
  replaceCampaignTokens,
  sanitizeCampaignSubject,
} from "@/lib/campaign-tokens";
import {
  evaluateCampaignRecipients,
  MAX_CAMPAIGN_ATTEMPTS,
} from "@/lib/db/campaign-progress";

export type CampaignAudienceType =
  "ALL" | "LOCATION" | "DISCIPLINE" | "COURSE" | "OVERDUE";

export type CampaignRecipient = { studentId: string; email: string };

function readCampaignRecipients(value: unknown): CampaignRecipient[] {
  if (!Array.isArray(value)) return [];
  const recipients: CampaignRecipient[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const record = entry as { studentId?: unknown; email?: unknown };
    if (
      typeof record.studentId !== "string" ||
      typeof record.email !== "string"
    ) {
      continue;
    }
    const email = record.email.trim().toLowerCase();
    if (!email) continue;
    recipients.push({ studentId: record.studentId, email });
  }
  return recipients;
}

export const CAMPAIGN_AUDIENCE_LABELS: Record<CampaignAudienceType, string> = {
  ALL: "All active members",
  LOCATION: "Members at a location",
  DISCIPLINE: "Members training a discipline",
  COURSE: "Members in a course",
  OVERDUE: "Members with an overdue balance",
};

type ResolvedAudience = {
  recipients: CampaignRecipient[];
  label: string;
  optedOutCount: number;
  duplicateCount: number;
  missingEmailCount: number;
};

async function resolveAudience(
  audienceType: CampaignAudienceType,
  audienceRefId: string | null,
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<ResolvedAudience> {
  let label = CAMPAIGN_AUDIENCE_LABELS[audienceType];
  let students: {
    id: string;
    email: string | null;
    guardianEmail: string | null;
    emailOptOut: boolean;
  }[] = [];

  if (audienceType === "ALL") {
    students = await client.student.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        email: true,
        guardianEmail: true,
        emailOptOut: true,
      },
    });
  } else if (audienceType === "LOCATION" && audienceRefId) {
    const location = await client.location.findUnique({
      where: { id: audienceRefId },
      select: { name: true },
    });
    label = `Members at ${location?.name ?? "a location"}`;
    students = await client.student.findMany({
      where: {
        status: "ACTIVE",
        locations: { some: { locationId: audienceRefId } },
      },
      select: {
        id: true,
        email: true,
        guardianEmail: true,
        emailOptOut: true,
      },
    });
  } else if (audienceType === "DISCIPLINE" && audienceRefId) {
    const discipline = await client.discipline.findUnique({
      where: { id: audienceRefId },
      select: { name: true },
    });
    label = `${discipline?.name ?? "A discipline"} members`;
    students = await client.student.findMany({
      where: {
        status: "ACTIVE",
        disciplines: { some: { disciplineId: audienceRefId } },
      },
      select: {
        id: true,
        email: true,
        guardianEmail: true,
        emailOptOut: true,
      },
    });
  } else if (audienceType === "COURSE" && audienceRefId) {
    const course = await client.course.findUnique({
      where: { id: audienceRefId },
      select: { name: true, locationId: true, disciplineId: true },
    });
    if (course) {
      label = `${course.name} members`;
      students = await client.student.findMany({
        where: {
          status: "ACTIVE",
          locations: { some: { locationId: course.locationId } },
          disciplines: { some: { disciplineId: course.disciplineId } },
        },
        select: {
          id: true,
          email: true,
          guardianEmail: true,
          emailOptOut: true,
        },
      });
    }
  } else if (audienceType === "OVERDUE") {
    label = "Members with an overdue balance";
    const invoices = await client.invoice.findMany({
      where: { status: "OPEN", dueDate: { lt: startOfToday() } },
      select: {
        studentId: true,
        taxCents: true,
        items: { select: { quantity: true, unitPriceCents: true } },
        payments: { select: { amountCents: true } },
        student: {
          select: {
            email: true,
            guardianEmail: true,
            emailOptOut: true,
          },
        },
      },
    });
    const seen = new Set<string>();
    const overdue: {
      id: string;
      email: string | null;
      guardianEmail: string | null;
      emailOptOut: boolean;
    }[] = [];
    for (const invoice of invoices) {
      if (seen.has(invoice.studentId)) continue;
      if (computeInvoiceFinancials(invoice).balanceCents <= 0) continue;
      seen.add(invoice.studentId);
      overdue.push({
        id: invoice.studentId,
        email: invoice.student.email,
        guardianEmail: invoice.student.guardianEmail,
        emailOptOut: invoice.student.emailOptOut,
      });
    }
    students = overdue;
  }

  // Student → guardian email fallback, deduped by address. Members who paused
  // non-essential email are skipped (campaigns are marketing).
  const byEmail = new Map<string, CampaignRecipient>();
  let optedOutCount = 0;
  let duplicateCount = 0;
  let missingEmailCount = 0;
  for (const student of students) {
    if (student.emailOptOut) {
      optedOutCount++;
      continue;
    }
    const email = (
      student.email?.trim() ||
      student.guardianEmail?.trim() ||
      ""
    ).toLowerCase();
    if (!email) {
      missingEmailCount++;
      continue;
    }
    if (byEmail.has(email)) {
      duplicateCount++;
      continue;
    }
    byEmail.set(email, { studentId: student.id, email });
  }

  return {
    recipients: [...byEmail.values()],
    label,
    optedOutCount,
    duplicateCount,
    missingEmailCount,
  };
}

export type CampaignAudiencePreview = {
  recipientCount: number;
  optedOutCount: number;
  duplicateCount: number;
  missingEmailCount: number;
  sample: { studentName: string; locationName: string } | null;
};

export async function previewCampaignAudience(
  audienceType: CampaignAudienceType,
  audienceRefId: string | null,
): Promise<CampaignAudiencePreview> {
  const audience = await resolveAudience(audienceType, audienceRefId);
  const first = audience.recipients[0];
  let sample: CampaignAudiencePreview["sample"] = null;
  if (first) {
    const student = await prisma.student.findUnique({
      where: { id: first.studentId },
      select: {
        firstName: true,
        lastName: true,
        locations: {
          where: { isPrimary: true },
          select: { location: { select: { name: true } } },
          take: 1,
        },
      },
    });
    if (student) {
      sample = {
        studentName: `${student.firstName} ${student.lastName}`,
        locationName: student.locations[0]?.location.name ?? "",
      };
    }
  }
  return {
    recipientCount: audience.recipients.length,
    optedOutCount: audience.optedOutCount,
    duplicateCount: audience.duplicateCount,
    missingEmailCount: audience.missingEmailCount,
    sample,
  };
}

export async function createCampaign(input: {
  subject: string;
  body: string;
  audienceType: CampaignAudienceType;
  audienceRefId: string | null;
  createdById: string | null;
  status?: "QUEUED" | "DRAFT";
}): Promise<{ id: string; recipientCount: number; label: string }> {
  const status = input.status ?? "QUEUED";
  const { recipients, label } = await resolveAudience(
    input.audienceType,
    input.audienceRefId,
  );
  // Drafts keep only the audience definition; recipients are resolved fresh
  // when the draft is queued (and re-filtered again at send time).
  const storedRecipients = status === "DRAFT" ? [] : recipients;

  const campaign = await prisma.emailCampaign.create({
    data: {
      subject: input.subject,
      body: input.body,
      audienceType: input.audienceType,
      audienceRefId: input.audienceRefId,
      audienceLabel: label,
      recipients: storedRecipients as unknown as Prisma.InputJsonValue,
      recipientCount: storedRecipients.length,
      status,
      createdById: input.createdById,
    },
    select: { id: true },
  });

  return { id: campaign.id, recipientCount: recipients.length, label };
}

export async function queueCampaignDraft(id: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "email_campaigns" WHERE "id" = ${id} FOR UPDATE`;
    const campaign = await tx.emailCampaign.findUnique({
      where: { id },
      select: {
        status: true,
        audienceType: true,
        audienceRefId: true,
      },
    });
    if (!campaign || campaign.status !== "DRAFT") return false;
    const audience = await resolveAudience(
      campaign.audienceType as CampaignAudienceType,
      campaign.audienceRefId,
      tx,
    );
    await tx.emailCampaign.update({
      where: { id },
      data: {
        status: "QUEUED",
        audienceLabel: audience.label,
        recipients: audience.recipients as unknown as Prisma.InputJsonValue,
        recipientCount: audience.recipients.length,
      },
    });
    return true;
  });
}

export type CampaignDetail = CampaignRow & {
  body: string;
  createdByName: string | null;
  recipients: CampaignRecipient[];
};

export type CampaignDeliveryRow = {
  email: string;
  status: "SENT" | "FAILED" | "PENDING";
  sentAt: Date | null;
  errorMessage: string | null;
};

export async function getCampaignDeliveryRows(
  campaignId: string,
  recipients: CampaignRecipient[],
): Promise<CampaignDeliveryRow[]> {
  const logs = await prisma.notificationLog.findMany({
    where: { assessmentId: { startsWith: `campaign:${campaignId}:` } },
    orderBy: { sentAt: "desc" },
    select: { sentTo: true, status: true, sentAt: true, errorMessage: true },
  });
  const byEmail = new Map<string, (typeof logs)[number]>();
  for (const log of logs) {
    if (!byEmail.has(log.sentTo)) byEmail.set(log.sentTo, log);
  }
  return recipients.map((recipient) => {
    const log = byEmail.get(recipient.email);
    if (!log) {
      return {
        email: recipient.email,
        status: "PENDING",
        sentAt: null,
        errorMessage: null,
      };
    }
    return {
      email: recipient.email,
      status: log.status === "SENT" ? "SENT" : "FAILED",
      sentAt: log.sentAt,
      errorMessage: log.errorMessage,
    };
  });
}

export async function getCampaignById(
  id: string,
): Promise<CampaignDetail | null> {
  const campaign = await prisma.emailCampaign.findUnique({
    where: { id },
    select: {
      id: true,
      subject: true,
      body: true,
      audienceType: true,
      audienceRefId: true,
      audienceLabel: true,
      recipients: true,
      recipientCount: true,
      sentCount: true,
      failedCount: true,
      status: true,
      createdAt: true,
      sentAt: true,
      createdBy: { select: { name: true } },
    },
  });
  if (!campaign) return null;
  let recipients = readCampaignRecipients(campaign.recipients);
  let audienceLabel = campaign.audienceLabel;
  let recipientCount = campaign.recipientCount;
  if (campaign.status === "DRAFT") {
    const audience = await resolveAudience(
      campaign.audienceType as CampaignAudienceType,
      campaign.audienceRefId,
    );
    recipients = audience.recipients;
    audienceLabel = audience.label;
    recipientCount = audience.recipients.length;
  }
  return {
    id: campaign.id,
    subject: campaign.subject,
    body: campaign.body,
    audienceType: campaign.audienceType,
    audienceRefId: campaign.audienceRefId,
    audienceLabel,
    recipients,
    recipientCount,
    sentCount: campaign.sentCount,
    failedCount: campaign.failedCount,
    status: campaign.status,
    createdAt: campaign.createdAt,
    sentAt: campaign.sentAt,
    createdByName: campaign.createdBy?.name ?? null,
  };
}

export type CampaignRow = {
  id: string;
  subject: string;
  audienceType: string;
  audienceRefId: string | null;
  audienceLabel: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  status: string;
  createdAt: Date;
  sentAt: Date | null;
};

export async function listCampaigns(limit = 50): Promise<CampaignRow[]> {
  return prisma.emailCampaign.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      subject: true,
      audienceType: true,
      audienceRefId: true,
      audienceLabel: true,
      recipientCount: true,
      sentCount: true,
      failedCount: true,
      status: true,
      createdAt: true,
      sentAt: true,
    },
  });
}

// Re-filters a campaign recipient snapshot against the live student roster:
// inactive/deleted students and opt-outs are dropped, current email (with
// guardian fallback) is resolved, and duplicate addresses are collapsed.
async function refilterCampaignRecipients(
  client: Prisma.TransactionClient,
  recipients: readonly CampaignRecipient[],
): Promise<CampaignRecipient[]> {
  if (recipients.length === 0) return [];
  const students = await client.student.findMany({
    where: {
      id: {
        in: [...new Set(recipients.map((recipient) => recipient.studentId))],
      },
    },
    select: {
      id: true,
      status: true,
      email: true,
      guardianEmail: true,
      emailOptOut: true,
    },
  });
  const studentById = new Map(students.map((student) => [student.id, student]));
  const seenEmails = new Set<string>();
  const filtered: CampaignRecipient[] = [];
  for (const recipient of recipients) {
    const student = studentById.get(recipient.studentId);
    if (!student || student.status !== "ACTIVE" || student.emailOptOut) {
      continue;
    }
    const email = (
      student.email?.trim() ||
      student.guardianEmail?.trim() ||
      ""
    ).toLowerCase();
    if (!email || seenEmails.has(email)) continue;
    seenEmails.add(email);
    filtered.push({ studentId: student.id, email });
  }
  return filtered;
}

type CampaignClaim = {
  logId: string;
  assessmentId: string;
  recipient: CampaignRecipient;
  subject: string;
  body: string;
};

type ClaimBatchResult =
  | { kind: "skip" }
  | { kind: "finished" }
  | { kind: "waiting" }
  | { kind: "claimed"; claims: CampaignClaim[] };

async function claimCampaignBatch(input: {
  campaignId: string;
  batchSize: number;
  attemptedAssessmentIds: ReadonlySet<string>;
  appName: string;
  now: Date;
}): Promise<ClaimBatchResult> {
  return prisma.$transaction(async (tx) => {
    // Lock the campaign row so overlapping scheduler ticks / cron requests
    // serialise their per-recipient claims instead of double-sending.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "email_campaigns" WHERE "id" = ${input.campaignId} FOR UPDATE
    `;
    if (locked.length === 0) return { kind: "skip" };
    const campaign = await tx.emailCampaign.findUnique({
      where: { id: input.campaignId },
    });
    if (
      !campaign ||
      (campaign.status !== "QUEUED" && campaign.status !== "SENDING")
    ) {
      return { kind: "skip" };
    }

    const snapshot = readCampaignRecipients(campaign.recipients);
    const recipients = await refilterCampaignRecipients(tx, snapshot);
    if (
      recipients.length !== snapshot.length ||
      recipients.some(
        (recipient, index) =>
          recipient.studentId !== snapshot[index]?.studentId ||
          recipient.email !== snapshot[index]?.email,
      )
    ) {
      await tx.emailCampaign.update({
        where: { id: campaign.id },
        data: {
          recipients: recipients as unknown as Prisma.InputJsonValue,
          recipientCount: recipients.length,
        },
      });
    }

    const prefix = `campaign:${campaign.id}:`;
    const logs = await tx.notificationLog.findMany({
      where: { assessmentId: { startsWith: prefix } },
      select: { assessmentId: true, status: true, sentAt: true },
    });
    const progress = evaluateCampaignRecipients({
      campaignId: campaign.id,
      recipients,
      logs,
      now: input.now,
      maxAttempts: MAX_CAMPAIGN_ATTEMPTS,
    });
    if (progress.done) {
      await tx.emailCampaign.update({
        where: { id: campaign.id },
        data: {
          sentCount: progress.sentCount,
          failedCount: progress.failedCount,
          status: "SENT",
          sentAt: campaign.sentAt ?? input.now,
        },
      });
      return { kind: "finished" };
    }

    const pending = recipients.filter((recipient) => {
      const state = progress.byEmail.get(recipient.email);
      if (!state?.retryable) return false;
      return !input.attemptedAssessmentIds.has(`${prefix}${recipient.email}`);
    });
    if (pending.length === 0) {
      if (progress.inFlightCount > 0 && campaign.status !== "SENDING") {
        await tx.emailCampaign.update({
          where: { id: campaign.id },
          data: { status: "SENDING" },
        });
      }
      return { kind: "waiting" };
    }
    const slice = pending.slice(0, input.batchSize);
    const studentIds = [
      ...new Set(slice.map((recipient) => recipient.studentId)),
    ];
    const students = await tx.student.findMany({
      where: { id: { in: studentIds } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        locations: {
          where: { isPrimary: true },
          select: { location: { select: { name: true } } },
          take: 1,
        },
      },
    });
    const studentById = new Map(
      students.map((student) => [student.id, student]),
    );

    const claims: CampaignClaim[] = [];
    for (const recipient of slice) {
      const assessmentId = `${prefix}${recipient.email}`;
      const student = studentById.get(recipient.studentId);
      const tokens = {
        studentName: student ? `${student.firstName} ${student.lastName}` : "",
        appName: input.appName,
        locationName: student?.locations[0]?.location.name || input.appName,
      };
      const subject = sanitizeCampaignSubject(
        replaceCampaignTokens(campaign.subject, tokens),
      );
      const body = renderCampaignTokensForEmail(campaign.body, tokens);
      const claim = await tx.notificationLog.create({
        data: {
          assessmentId,
          type: "CAMPAIGN",
          sentTo: recipient.email,
          subject,
          status: "SENDING",
          sentBy: campaign.createdById
            ? { connect: { id: campaign.createdById } }
            : undefined,
        },
        select: { id: true },
      });
      claims.push({
        logId: claim.id,
        assessmentId,
        recipient,
        subject,
        body,
      });
    }
    await tx.emailCampaign.update({
      where: { id: campaign.id },
      data: { status: "SENDING" },
    });
    return { kind: "claimed", claims };
  });
}

async function reconcileCampaign(campaignId: string, now: Date): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "email_campaigns" WHERE "id" = ${campaignId} FOR UPDATE`;
    const campaign = await tx.emailCampaign.findUnique({
      where: { id: campaignId },
      select: {
        status: true,
        recipients: true,
        sentAt: true,
      },
    });
    if (
      !campaign ||
      (campaign.status !== "QUEUED" && campaign.status !== "SENDING")
    ) {
      return;
    }
    const recipients = readCampaignRecipients(campaign.recipients);
    const prefix = `campaign:${campaignId}:`;
    const logs = await tx.notificationLog.findMany({
      where: { assessmentId: { startsWith: prefix } },
      select: { assessmentId: true, status: true, sentAt: true },
    });
    const progress = evaluateCampaignRecipients({
      campaignId,
      recipients,
      logs,
      now,
      maxAttempts: MAX_CAMPAIGN_ATTEMPTS,
    });
    await tx.emailCampaign.update({
      where: { id: campaignId },
      data: {
        sentCount: progress.sentCount,
        failedCount: progress.failedCount,
        status: progress.done ? "SENT" : "SENDING",
        sentAt: progress.done ? (campaign.sentAt ?? now) : null,
      },
    });
  });
}

// Sends queued campaigns. Per-recipient claims are created under a campaign
// row lock before sending, so overlapping ticks or cron requests never
// double-send. FAILED recipients are retried on later ticks up to
// MAX_CAMPAIGN_ATTEMPTS (a fresh SENDING claim is treated as in flight; a
// stale one can be retried). The campaign completes (status SENT) once every
// recipient is either SENT or exhausted its attempts; sentCount/failedCount
// report the accurate outcome counts. Drains multiple campaigns per call up
// to `maxRecipients` so a backlog clears quickly while each tick stays
// bounded.
export async function processCampaigns(
  batchSize = 25,
  maxRecipients = 500,
): Promise<number> {
  const safeBatchSize = Math.max(1, batchSize);
  const safeMaxRecipients = Math.max(1, maxRecipients);
  const now = new Date();
  let totalSent = 0;
  let handled = 0;
  const attemptedAssessmentIds = new Set<string>();
  const blockedCampaignIds = new Set<string>();
  const { name: appName } = await getOrganizationSettings();

  for (;;) {
    if (handled >= safeMaxRecipients) break;
    const candidate = await prisma.emailCampaign.findFirst({
      where: {
        status: { in: ["QUEUED", "SENDING"] },
        ...(blockedCampaignIds.size > 0
          ? { id: { notIn: [...blockedCampaignIds] } }
          : {}),
      },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    if (!candidate) break;

    const batch = await claimCampaignBatch({
      campaignId: candidate.id,
      batchSize: Math.min(safeBatchSize, safeMaxRecipients - handled),
      attemptedAssessmentIds,
      appName,
      now,
    });
    if (batch.kind === "skip" || batch.kind === "finished") continue;
    if (batch.kind === "waiting") {
      blockedCampaignIds.add(candidate.id);
      continue;
    }

    let sentThisBatch = 0;
    for (const claim of batch.claims) {
      handled += 1;
      attemptedAssessmentIds.add(claim.assessmentId);
      const result = await sendBulkEmail(
        claim.recipient.email,
        claim.subject,
        claim.body,
        {
          assessmentId: claim.assessmentId,
          sentById: undefined,
          updateLogId: claim.logId,
        },
      );
      if (result.ok) sentThisBatch += 1;
    }
    totalSent += sentThisBatch;
    await reconcileCampaign(candidate.id, now);
  }

  return totalSent;
}
