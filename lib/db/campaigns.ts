import { prisma } from "@/lib/prisma";
import { sendBulkEmail } from "@/lib/email/mailer";
import { computeInvoiceFinancials, startOfToday } from "@/lib/db/memberships";
import { getOrganizationSettings } from "@/lib/settings";
import {
  renderCampaignTokensForEmail,
  replaceCampaignTokens,
} from "@/lib/campaign-tokens";

export type CampaignAudienceType =
  "ALL" | "LOCATION" | "DISCIPLINE" | "COURSE" | "OVERDUE";

export type CampaignRecipient = { studentId: string; email: string };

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
): Promise<ResolvedAudience> {
  let label = CAMPAIGN_AUDIENCE_LABELS[audienceType];
  let students: {
    id: string;
    email: string | null;
    guardianEmail: string | null;
    emailOptOut: boolean;
  }[] = [];

  if (audienceType === "ALL") {
    students = await prisma.student.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        email: true,
        guardianEmail: true,
        emailOptOut: true,
      },
    });
  } else if (audienceType === "LOCATION" && audienceRefId) {
    const location = await prisma.location.findUnique({
      where: { id: audienceRefId },
      select: { name: true },
    });
    label = `Members at ${location?.name ?? "a location"}`;
    students = await prisma.student.findMany({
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
    const discipline = await prisma.discipline.findUnique({
      where: { id: audienceRefId },
      select: { name: true },
    });
    label = `${discipline?.name ?? "A discipline"} members`;
    students = await prisma.student.findMany({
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
    const course = await prisma.course.findUnique({
      where: { id: audienceRefId },
      select: { name: true, locationId: true, disciplineId: true },
    });
    if (course) {
      label = `${course.name} members`;
      students = await prisma.student.findMany({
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
    const invoices = await prisma.invoice.findMany({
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
  const { recipients, label } = await resolveAudience(
    input.audienceType,
    input.audienceRefId,
  );

  const campaign = await prisma.emailCampaign.create({
    data: {
      subject: input.subject,
      body: input.body,
      audienceType: input.audienceType,
      audienceRefId: input.audienceRefId,
      audienceLabel: label,
      recipients,
      recipientCount: recipients.length,
      status: input.status ?? "QUEUED",
      createdById: input.createdById,
    },
    select: { id: true },
  });

  return { id: campaign.id, recipientCount: recipients.length, label };
}

export async function queueCampaignDraft(id: string): Promise<boolean> {
  const result = await prisma.emailCampaign.updateMany({
    where: { id, status: "DRAFT" },
    data: { status: "QUEUED" },
  });
  return result.count > 0;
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
    select: { sentTo: true, status: true, sentAt: true, errorMessage: true },
  });
  const byEmail = new Map(logs.map((log) => [log.sentTo, log]));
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
  return {
    id: campaign.id,
    subject: campaign.subject,
    body: campaign.body,
    audienceType: campaign.audienceType,
    audienceRefId: campaign.audienceRefId,
    audienceLabel: campaign.audienceLabel,
    recipients: (campaign.recipients as CampaignRecipient[] | null) ?? [],
    recipientCount: campaign.recipientCount,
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

// Sends queued campaigns. Idempotent: each recipient has a dedup key, so a
// replayed tick (or a crash that didn't persist sentCount) never double-sends.
// Drains multiple campaigns per call up to `maxRecipients` so a backlog clears
// quickly while each tick stays bounded.
export async function processCampaigns(
  batchSize = 25,
  maxRecipients = 500,
): Promise<number> {
  let totalSent = 0;
  let handled = 0;
  const { name: appName } = await getOrganizationSettings();

  for (;;) {
    if (handled >= maxRecipients) break;
    const campaign = await prisma.emailCampaign.findFirst({
      where: { status: { in: ["QUEUED", "SENDING"] } },
      orderBy: { createdAt: "asc" },
    });
    if (!campaign) break;

    const recipients = campaign.recipients as CampaignRecipient[];
    const slice = recipients.slice(
      campaign.sentCount,
      campaign.sentCount + batchSize,
    );

    if (slice.length === 0) {
      await prisma.emailCampaign.update({
        where: { id: campaign.id },
        data: { status: "SENT", sentAt: campaign.sentAt ?? new Date() },
      });
      continue;
    }

    const studentIds = [
      ...new Set(slice.map((recipient) => recipient.studentId)),
    ];
    const students = await prisma.student.findMany({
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

    let sent = 0;
    let failed = 0;
    for (const recipient of slice) {
      if (handled >= maxRecipients) break;
      handled++;
      const assessmentId = `campaign:${campaign.id}:${recipient.email}`;
      const already = await prisma.notificationLog.findFirst({
        where: { assessmentId },
        select: { id: true },
      });
      if (already) {
        sent++;
        continue;
      }
      const student = studentById.get(recipient.studentId);
      const tokens = {
        studentName: student ? `${student.firstName} ${student.lastName}` : "",
        appName,
        locationName: student?.locations[0]?.location.name || appName,
      };
      const subject = replaceCampaignTokens(campaign.subject, tokens);
      const body = renderCampaignTokensForEmail(campaign.body, tokens);
      const result = await sendBulkEmail(recipient.email, subject, body, {
        assessmentId,
        sentById: campaign.createdById ?? undefined,
      });
      if (result.ok) sent++;
      else failed++;
    }

    const nextSent = campaign.sentCount + sent;
    const nextFailed = campaign.failedCount + failed;
    const done = nextSent + nextFailed >= recipients.length;
    totalSent += sent;

    await prisma.emailCampaign.update({
      where: { id: campaign.id },
      data: {
        sentCount: nextSent,
        failedCount: nextFailed,
        status: done ? "SENT" : "SENDING",
        sentAt: done ? new Date() : null,
      },
    });
    // Keep draining: the next iteration continues this campaign if it isn't
    // done, or moves on to the next queued one.
  }

  return totalSent;
}
