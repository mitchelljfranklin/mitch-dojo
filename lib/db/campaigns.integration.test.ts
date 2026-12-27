import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createStudent, deleteStudent } from "@/lib/db/students";
import { createLocation, deleteLocation } from "@/lib/db/locations";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import {
  createCampaign,
  previewCampaignAudience,
  processCampaigns,
  queueCampaignDraft,
  getCampaignById,
  getCampaignDeliveryRows,
} from "@/lib/db/campaigns";
import { MAX_CAMPAIGN_ATTEMPTS } from "@/lib/db/campaign-progress";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let disciplineId: string;
let otherDisciplineId: string;
const studentIds: string[] = [];
const extraDisciplineIds: string[] = [];

async function makeStudent(
  label: string,
  opts: {
    email: string | null;
    guardianEmail?: string | null;
    disciplineId?: string;
  },
): Promise<string> {
  const id = await createStudent({
    firstName: label,
    lastName: `Camp${suffix}`,
    email: opts.email,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: opts.guardianEmail ?? null,
    guardianPhone: null,
    guardianRelationship: null,
    medicalMedications: null,
    medicalConditions: null,
    medicalInjuries: null,
    addressLine: null,
    city: null,
    state: null,
    postcode: null,
    country: null,
    status: "ACTIVE",
    notes: null,
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [opts.disciplineId ?? disciplineId],
  });
  studentIds.push(id);
  return id;
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const location = await createLocation({
    name: `Campaign Dojo ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 70,
  });
  locationId = location.id;
  const discipline = await createDiscipline(`Campaign Karate ${suffix}`);
  disciplineId = discipline.id;
  const other = await createDiscipline(`Campaign Judo ${suffix}`);
  otherDisciplineId = other.id;

  await makeStudent("Alpha", { email: `alpha-${suffix}@example.com` });
  // Guardian-only contact (no own email).
  await makeStudent("Bravo", {
    email: null,
    guardianEmail: `bravo-${suffix}@example.com`,
  });
  // Shares the guardian address of Alpha — must be deduped to one email.
  await makeStudent("Charlie", {
    email: null,
    guardianEmail: `alpha-${suffix}@example.com`,
  });
  // Different discipline — excluded from the DISCIPLINE audience.
  await makeStudent("Delta", {
    email: `delta-${suffix}@example.com`,
    disciplineId: otherDisciplineId,
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.notificationLog.deleteMany({
    where: { assessmentId: { startsWith: "campaign:" } },
  });
  await prisma.emailCampaign.deleteMany({
    where: { subject: { contains: suffix } },
  });
  for (const id of studentIds) {
    await deleteStudent(id).catch(() => undefined);
  }
  await deleteDiscipline(disciplineId).catch(() => undefined);
  await deleteDiscipline(otherDisciplineId).catch(() => undefined);
  for (const extraId of extraDisciplineIds) {
    await deleteDiscipline(extraId).catch(() => undefined);
  }
  await deleteLocation(locationId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("campaigns", () => {
  it("resolves and dedupes recipients (student → guardian fallback)", async () => {
    const all = await createCampaign({
      subject: `All members ${suffix}`,
      body: "Hello everyone",
      audienceType: "ALL",
      audienceRefId: null,
      createdById: null,
    });
    // The shared test DB holds students from other suites, so assert on the
    // addresses rather than an exact total: our three distinct addresses
    // appear once each, and Charlie's guardian address (== Alpha's) is deduped.
    const allRow = await prisma.emailCampaign.findUnique({
      where: { id: all.id },
      select: { recipients: true },
    });
    const addresses = (allRow!.recipients as { email: string }[]).map(
      (recipient) => recipient.email,
    );
    const ours = addresses.filter((email) => email.includes(suffix));
    expect(ours.sort()).toEqual(
      [
        `alpha-${suffix}@example.com`,
        `bravo-${suffix}@example.com`,
        `delta-${suffix}@example.com`,
      ].sort(),
    );
    expect(new Set(addresses).size).toBe(addresses.length);

    const byDiscipline = await createCampaign({
      subject: `Karate only ${suffix}`,
      body: "Hello karate",
      audienceType: "DISCIPLINE",
      audienceRefId: disciplineId,
      createdById: null,
    });
    // Only our two Karate students (Alpha + Bravo), no other suite's data.
    expect(byDiscipline.recipientCount).toBe(2);
  });

  it("processes queued campaigns, retries failures, and completes after the attempt cap", async () => {
    // SMTP is unconfigured in tests, so each send attempt logs FAILED.
    // Recipients are retried on later ticks up to MAX_CAMPAIGN_ATTEMPTS.
    for (let tick = 0; tick < MAX_CAMPAIGN_ATTEMPTS; tick++) {
      const sent = await processCampaigns(25);
      expect(sent).toBe(0);
    }

    // The oldest campaign (ALL) is now finished.
    const all = await prisma.emailCampaign.findFirst({
      where: { subject: `All members ${suffix}` },
    });
    expect(all?.status).toBe("SENT");
    expect(all?.failedCount).toBe(all?.recipientCount);

    const logs = await prisma.notificationLog.findMany({
      where: { assessmentId: { startsWith: `campaign:${all!.id}:` } },
    });
    expect(logs).toHaveLength(all!.recipientCount * MAX_CAMPAIGN_ATTEMPTS);
    expect(logs.every((log) => log.type === "CAMPAIGN")).toBe(true);
    // Our account is among them.
    expect(
      logs.some((log) => log.sentTo === `alpha-${suffix}@example.com`),
    ).toBe(true);
  });

  it("does not resend on a subsequent tick", async () => {
    for (let tick = 0; tick < MAX_CAMPAIGN_ATTEMPTS; tick++) {
      await processCampaigns(25); // drains the DISCIPLINE campaign
    }
    const before = await prisma.notificationLog.count({
      where: { assessmentId: { startsWith: "campaign:" } },
    });
    await processCampaigns(25);
    const after = await prisma.notificationLog.count({
      where: { assessmentId: { startsWith: "campaign:" } },
    });
    expect(after).toBe(before);
  });

  it("skips opted-out members and includes tax in the overdue audience", async () => {
    // An opted-out member is excluded from every audience.
    const optedOutId = await makeStudent("Echo", {
      email: `echo-${suffix}@example.com`,
    });
    await prisma.student.update({
      where: { id: optedOutId },
      data: { emailOptOut: true },
    });
    const all = await createCampaign({
      subject: `Optout ${suffix}`,
      body: "Hello",
      audienceType: "ALL",
      audienceRefId: null,
      createdById: null,
    });
    const allRow = await prisma.emailCampaign.findUnique({
      where: { id: all.id },
      select: { recipients: true },
    });
    expect(
      (allRow!.recipients as { email: string }[]).map(
        (recipient) => recipient.email,
      ),
    ).not.toContain(`echo-${suffix}@example.com`);

    // Overdue audience is tax-aware: items cover the subtotal, tax remains.
    const foxtrotId = await makeStudent("Foxtrot", {
      email: `foxtrot-${suffix}@example.com`,
    });
    const now = new Date();
    const due = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - 5),
    );
    await prisma.invoice.create({
      data: {
        number: 950_000 + Math.floor(Math.random() * 40_000),
        studentId: foxtrotId,
        status: "OPEN",
        issueDate: due,
        dueDate: due,
        taxCents: 100,
        taxLabel: "GST",
        items: {
          create: { description: "Plan", quantity: 1, unitPriceCents: 1000 },
        },
        payments: {
          create: { amountCents: 1000, method: "CASH", paidAt: due },
        },
      },
    });

    const overdue = await createCampaign({
      subject: `Overdue ${suffix}`,
      body: "Pay please",
      audienceType: "OVERDUE",
      audienceRefId: null,
      createdById: null,
    });
    const overdueRow = await prisma.emailCampaign.findUnique({
      where: { id: overdue.id },
      select: { recipients: true },
    });
    expect(
      (overdueRow!.recipients as { email: string }[]).map(
        (recipient) => recipient.email,
      ),
    ).toContain(`foxtrot-${suffix}@example.com`);
  });

  it("previews audience counts (recipients, opt-outs, duplicates)", async () => {
    const previewDiscipline = await createDiscipline(
      `Campaign Preview Karate ${suffix}`,
    );
    extraDisciplineIds.push(previewDiscipline.id);
    await makeStudent("Hotel", {
      email: `hotel-${suffix}@example.com`,
      disciplineId: previewDiscipline.id,
    });
    await makeStudent("India", {
      email: null,
      guardianEmail: `india-${suffix}@example.com`,
      disciplineId: previewDiscipline.id,
    });
    // Shares India's guardian address — deduped away.
    await makeStudent("Juliet", {
      email: null,
      guardianEmail: `india-${suffix}@example.com`,
      disciplineId: previewDiscipline.id,
    });
    const optedOutId = await makeStudent("Kilo", {
      email: `kilo-${suffix}@example.com`,
      disciplineId: previewDiscipline.id,
    });
    await prisma.student.update({
      where: { id: optedOutId },
      data: { emailOptOut: true },
    });

    const preview = await previewCampaignAudience(
      "DISCIPLINE",
      previewDiscipline.id,
    );
    expect(preview.recipientCount).toBe(2);
    expect(preview.duplicateCount).toBe(1);
    expect(preview.optedOutCount).toBe(1);
    expect(preview.sample?.studentName).toContain(`Camp${suffix}`);
    expect(preview.sample?.locationName).toContain(`Campaign Dojo ${suffix}`);
  });

  it("batches by processed recipients, retries failed recipients, and counts failures accurately", async () => {
    // Drain anything earlier tests queued so this campaign is the oldest one.
    for (let tick = 0; tick < MAX_CAMPAIGN_ATTEMPTS; tick++) {
      await processCampaigns(25);
    }

    const batchDiscipline = await createDiscipline(
      `Campaign Batch Karate ${suffix}`,
    );
    extraDisciplineIds.push(batchDiscipline.id);
    await makeStudent("Lima", {
      email: `lima-${suffix}@example.com`,
      disciplineId: batchDiscipline.id,
    });
    await makeStudent("Mike", {
      email: `mike-${suffix}@example.com`,
      disciplineId: batchDiscipline.id,
    });
    await makeStudent("November", {
      email: `november-${suffix}@example.com`,
      disciplineId: batchDiscipline.id,
    });

    const campaign = await createCampaign({
      subject: `Batch ${suffix}`,
      body: "Hello batch",
      audienceType: "DISCIPLINE",
      audienceRefId: batchDiscipline.id,
      createdById: null,
    });
    expect(campaign.recipientCount).toBe(3);

    const row = await prisma.emailCampaign.findUniqueOrThrow({
      where: { id: campaign.id },
      select: { recipients: true },
    });
    const recipients = row.recipients as { email: string }[];
    await prisma.notificationLog.create({
      data: {
        assessmentId: `campaign:${campaign.id}:${recipients[0].email}`,
        type: "CAMPAIGN",
        sentTo: recipients[0].email,
        subject: `Batch ${suffix}`,
        status: "FAILED",
        errorMessage: "seeded failure",
      },
    });

    // One tick retries the seeded FAILED recipient and gives the other two
    // their first attempt; failedCount counts distinct failed recipients,
    // not attempts.
    await processCampaigns(25);
    let current = await prisma.emailCampaign.findUniqueOrThrow({
      where: { id: campaign.id },
    });
    expect(current.status).toBe("SENDING");
    expect(current.sentCount).toBe(0);
    expect(current.failedCount).toBe(3);
    expect(
      await prisma.notificationLog.count({
        where: {
          assessmentId: `campaign:${campaign.id}:${recipients[0].email}`,
        },
      }),
    ).toBe(2);
    expect(
      await prisma.notificationLog.count({
        where: { assessmentId: { startsWith: `campaign:${campaign.id}:` } },
      }),
    ).toBe(4);

    // Remaining attempts are retried on later ticks, then the campaign
    // completes with failedCount reflecting the final outcome.
    await processCampaigns(25);
    current = await prisma.emailCampaign.findUniqueOrThrow({
      where: { id: campaign.id },
    });
    expect(current.status).toBe("SENDING");
    await processCampaigns(25);
    current = await prisma.emailCampaign.findUniqueOrThrow({
      where: { id: campaign.id },
    });
    expect(current.status).toBe("SENT");
    expect(current.sentCount).toBe(0);
    expect(current.failedCount).toBe(3);
    expect(
      await prisma.notificationLog.count({
        where: { assessmentId: { startsWith: `campaign:${campaign.id}:` } },
      }),
    ).toBe(3 * MAX_CAMPAIGN_ATTEMPTS);

    // Delivery rows are ordered latest-first per recipient.
    const detail = await getCampaignById(campaign.id);
    const delivery = await getCampaignDeliveryRows(
      campaign.id,
      detail!.recipients,
    );
    expect(delivery).toHaveLength(3);
    expect(delivery.every((entry) => entry.status === "FAILED")).toBe(true);
  });

  it("excludes drafts from the scheduler and fills campaign tokens per recipient", async () => {
    const draft = await createCampaign({
      subject: `Token draft {{studentName}} ${suffix}`,
      body: "Hi {{studentName}} at {{locationName}} from {{appName}}",
      audienceType: "DISCIPLINE",
      audienceRefId: disciplineId,
      createdById: null,
      status: "DRAFT",
    });

    await processCampaigns(25);
    const stillDraft = await prisma.emailCampaign.findUnique({
      where: { id: draft.id },
    });
    expect(stillDraft?.status).toBe("DRAFT");
    expect(
      await prisma.notificationLog.count({
        where: { assessmentId: { startsWith: `campaign:${draft.id}:` } },
      }),
    ).toBe(0);

    // Drafts store only the audience definition; recipients resolve at queue.
    const storedDraft = await prisma.emailCampaign.findUniqueOrThrow({
      where: { id: draft.id },
      select: { recipients: true, recipientCount: true },
    });
    expect(storedDraft.recipients).toEqual([]);
    expect(storedDraft.recipientCount).toBe(0);
    const draftDetail = await getCampaignById(draft.id);
    expect(draftDetail?.recipients.length).toBeGreaterThan(0);

    expect(await queueCampaignDraft(draft.id)).toBe(true);
    for (let tick = 0; tick < MAX_CAMPAIGN_ATTEMPTS; tick++) {
      await processCampaigns(25);
    }
    const sentCampaign = await prisma.emailCampaign.findUnique({
      where: { id: draft.id },
    });
    expect(sentCampaign?.status).toBe("SENT");

    const logs = await prisma.notificationLog.findMany({
      where: { assessmentId: { startsWith: `campaign:${draft.id}:` } },
    });
    expect(logs.length).toBeGreaterThan(0);
    for (const log of logs) {
      expect(log.subject).toContain(`Camp${suffix}`);
      expect(log.subject).not.toContain("{{");
    }
  });

  it("re-resolves drafts at queue time and sends to current email only", async () => {
    const draftDiscipline = await createDiscipline(
      `Campaign Draft Karate ${suffix}`,
    );
    extraDisciplineIds.push(draftDiscipline.id);
    const keepId = await makeStudent("Oscar", {
      email: `oscar-${suffix}@example.com`,
      disciplineId: draftDiscipline.id,
    });
    const optOutId = await makeStudent("Papa", {
      email: `papa-${suffix}@example.com`,
      disciplineId: draftDiscipline.id,
    });
    const draft = await createCampaign({
      subject: `Draft refresh ${suffix}`,
      body: "Hello",
      audienceType: "DISCIPLINE",
      audienceRefId: draftDiscipline.id,
      createdById: null,
      status: "DRAFT",
    });
    expect(draft.recipientCount).toBe(2);
    await prisma.student.update({
      where: { id: optOutId },
      data: { emailOptOut: true },
    });
    await prisma.student.update({
      where: { id: keepId },
      data: { email: `oscar-new-${suffix}@example.com` },
    });

    expect(await queueCampaignDraft(draft.id)).toBe(true);
    const queued = await prisma.emailCampaign.findUniqueOrThrow({
      where: { id: draft.id },
      select: { recipients: true, recipientCount: true },
    });
    expect(queued.recipientCount).toBe(1);
    expect(queued.recipients).toEqual([
      { studentId: keepId, email: `oscar-new-${suffix}@example.com` },
    ]);

    await processCampaigns(25);
    const logs = await prisma.notificationLog.findMany({
      where: { assessmentId: { startsWith: `campaign:${draft.id}:` } },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]?.sentTo).toBe(`oscar-new-${suffix}@example.com`);
    expect(
      logs.some((log) => log.sentTo === `papa-${suffix}@example.com`),
    ).toBe(false);
  });

  it("skips recipients with a fresh in-flight claim from an overlapping tick", async () => {
    const overlapDiscipline = await createDiscipline(
      `Campaign Overlap Karate ${suffix}`,
    );
    extraDisciplineIds.push(overlapDiscipline.id);
    await makeStudent("Quebec", {
      email: `quebec-${suffix}@example.com`,
      disciplineId: overlapDiscipline.id,
    });
    const campaign = await createCampaign({
      subject: `Overlap ${suffix}`,
      body: "Hello",
      audienceType: "DISCIPLINE",
      audienceRefId: overlapDiscipline.id,
      createdById: null,
    });
    const email = `quebec-${suffix}@example.com`;
    await prisma.notificationLog.create({
      data: {
        assessmentId: `campaign:${campaign.id}:${email}`,
        type: "CAMPAIGN",
        sentTo: email,
        subject: `Overlap ${suffix}`,
        status: "SENDING",
      },
    });
    const before = await prisma.notificationLog.count({
      where: { assessmentId: { startsWith: `campaign:${campaign.id}:` } },
    });
    await processCampaigns(25);
    const after = await prisma.notificationLog.count({
      where: { assessmentId: { startsWith: `campaign:${campaign.id}:` } },
    });
    expect(after).toBe(before);
    const current = await prisma.emailCampaign.findUniqueOrThrow({
      where: { id: campaign.id },
    });
    expect(current.status).toBe("SENDING");
  });
});
