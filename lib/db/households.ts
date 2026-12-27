import type { Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { listDocuments } from "@/lib/db/agreements";
import { computeInvoiceFinancials } from "@/lib/db/memberships";

// A family grouping — siblings share a household and its contact details.
// Purely organisational; invoices stay per student.
export type HouseholdInput = {
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  notes: string | null;
};

export type HouseholdMember = {
  id: string;
  firstName: string;
  lastName: string;
  status: "TRIAL" | "ACTIVE" | "INACTIVE" | "ALUMNI";
  beltName: string | null;
  beltColorHex: string | null;
  primaryLocationName: string | null;
};

export async function listHouseholds() {
  const households = await prisma.household.findMany({
    orderBy: { name: "asc" },
    include: {
      students: {
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        select: {
          id: true,
          firstName: true,
          lastName: true,
          status: true,
          locations: {
            select: {
              isPrimary: true,
              location: { select: { name: true } },
            },
          },
          belts: {
            orderBy: [
              { awardedAt: "desc" },
              { beltRangeEntry: { order: "desc" } },
            ],
            take: 1,
            select: {
              beltName: true,
              colorHex: true,
              beltRangeEntry: { select: { name: true, colorHex: true } },
            },
          },
        },
      },
    },
  });
  return households.map((household) => ({
    id: household.id,
    name: household.name,
    contactName: household.contactName,
    contactEmail: household.contactEmail,
    contactPhone: household.contactPhone,
    notes: household.notes,
    members: household.students.map((student): HouseholdMember => {
      const latestBelt = student.belts[0];
      const primaryLocation =
        student.locations.find((link) => link.isPrimary)?.location.name ??
        student.locations[0]?.location.name ??
        null;
      return {
        id: student.id,
        firstName: student.firstName,
        lastName: student.lastName,
        status: student.status,
        beltName:
          latestBelt?.beltName ?? latestBelt?.beltRangeEntry?.name ?? null,
        beltColorHex:
          latestBelt?.colorHex ?? latestBelt?.beltRangeEntry?.colorHex ?? null,
        primaryLocationName: primaryLocation,
      };
    }),
  }));
}

export type HouseholdListItem = Awaited<
  ReturnType<typeof listHouseholds>
>[number];

export type HouseholdConsentSummary = {
  signed: number;
  total: number;
  needsReSign: number;
  unsigned: number;
  current: boolean;
};

// Enabled documents × active/trial household member signatures, matching the
// compliance matrix (INACTIVE/ALUMNI members are excluded) and the student
// record's agreement status rules (a signature counts only for the current
// document version).
export async function getHouseholdConsentSummaries(
  households: { id: string; memberIds: string[] }[],
): Promise<Map<string, HouseholdConsentSummary>> {
  const summaries = new Map<string, HouseholdConsentSummary>();
  if (households.length === 0) return summaries;

  const memberIds = [...new Set(households.flatMap((row) => row.memberIds))];
  const [documents, signatures, activeMembers] = await Promise.all([
    listDocuments(true),
    memberIds.length > 0
      ? prisma.studentAgreement.findMany({
          where: { studentId: { in: memberIds } },
          select: { studentId: true, documentId: true, version: true },
        })
      : Promise.resolve([]),
    memberIds.length > 0
      ? prisma.student.findMany({
          where: { id: { in: memberIds }, status: { in: ["ACTIVE", "TRIAL"] } },
          select: { id: true },
        })
      : Promise.resolve([]),
  ]);
  const eligibleMemberIds = new Set(activeMembers.map((row) => row.id));
  const signedVersion = new Map<string, number>();
  for (const signature of signatures) {
    signedVersion.set(
      `${signature.studentId}:${signature.documentId}`,
      signature.version,
    );
  }

  for (const household of households) {
    let signed = 0;
    let needsReSign = 0;
    let unsigned = 0;
    let countedMembers = 0;
    for (const memberId of household.memberIds) {
      if (!eligibleMemberIds.has(memberId)) continue;
      countedMembers += 1;
      for (const document of documents) {
        const version = signedVersion.get(`${memberId}:${document.id}`);
        if (version === undefined) unsigned += 1;
        else if (version === document.version) signed += 1;
        else needsReSign += 1;
      }
    }
    const total = countedMembers * documents.length;
    summaries.set(household.id, {
      signed,
      total,
      needsReSign,
      unsigned,
      current: total > 0 && signed === total,
    });
  }
  return summaries;
}

// Positive outstanding OPEN invoice balances summed across a household's
// current members. Limitation: invoices follow the student's CURRENT household
// assignment, so a student who moved households carries their invoice history
// to the new household (invoices are not snapshotted per household).
export async function getHouseholdOutstandingBalances(
  householdIds: string[],
): Promise<Map<string, number>> {
  const balances = new Map<string, number>();
  if (householdIds.length === 0) return balances;

  const invoices = await prisma.invoice.findMany({
    where: {
      student: { householdId: { in: householdIds } },
      status: "OPEN",
    },
    select: {
      taxCents: true,
      items: { select: { quantity: true, unitPriceCents: true } },
      payments: { select: { amountCents: true } },
      student: { select: { householdId: true } },
    },
  });

  for (const invoice of invoices) {
    const householdId = invoice.student.householdId;
    if (!householdId) continue;
    const { balanceCents } = computeInvoiceFinancials(invoice);
    if (balanceCents > 0) {
      balances.set(
        householdId,
        (balances.get(householdId) ?? 0) + balanceCents,
      );
    }
  }
  return balances;
}

export type HouseholdPortalLinkState = {
  expiresAt: Date;
  active: boolean;
};

export async function getHouseholdPortalLinkStates(
  householdIds: string[],
  now: Date = new Date(),
): Promise<Map<string, HouseholdPortalLinkState>> {
  const states = new Map<string, HouseholdPortalLinkState>();
  if (householdIds.length === 0) return states;

  const tokens = await prisma.portalToken.findMany({
    where: { householdId: { in: householdIds } },
    orderBy: { createdAt: "desc" },
    select: { householdId: true, expiresAt: true },
  });
  for (const token of tokens) {
    if (!token.householdId || states.has(token.householdId)) continue;
    states.set(token.householdId, {
      expiresAt: token.expiresAt,
      active: token.expiresAt > now,
    });
  }
  return states;
}

export type HouseholdStudentOption = {
  id: string;
  name: string;
  householdId: string | null;
  householdName: string | null;
  beltName: string | null;
  beltColorHex: string | null;
};

export async function listHouseholdStudentOptions(): Promise<
  HouseholdStudentOption[]
> {
  const students = await prisma.student.findMany({
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      householdId: true,
      household: { select: { name: true } },
      belts: {
        orderBy: [{ awardedAt: "desc" }, { beltRangeEntry: { order: "desc" } }],
        take: 1,
        select: {
          beltName: true,
          colorHex: true,
          beltRangeEntry: { select: { name: true, colorHex: true } },
        },
      },
    },
  });
  return students.map((student) => {
    const latestBelt = student.belts[0];
    return {
      id: student.id,
      name: `${student.firstName} ${student.lastName}`,
      householdId: student.householdId,
      householdName: student.household?.name ?? null,
      beltName:
        latestBelt?.beltName ?? latestBelt?.beltRangeEntry?.name ?? null,
      beltColorHex:
        latestBelt?.colorHex ?? latestBelt?.beltRangeEntry?.colorHex ?? null,
    };
  });
}

export type HouseholdMemberSummary = {
  assigned: number;
  unassigned: number;
  memberCount: number;
};

async function assertHouseholdStudentsExist(
  tx: Prisma.TransactionClient,
  studentIds: string[],
) {
  if (studentIds.length === 0) return;
  const existing = await tx.student.findMany({
    where: { id: { in: studentIds } },
    select: { id: true },
  });
  if (existing.length !== studentIds.length) {
    throw new Error("One or more selected students no longer exist.");
  }
}

async function syncHouseholdMembersInTransaction(
  tx: Prisma.TransactionClient,
  householdId: string,
  studentIds: string[],
): Promise<HouseholdMemberSummary> {
  const uniqueIds = [...new Set(studentIds)];
  await assertHouseholdStudentsExist(tx, uniqueIds);
  const current = await tx.student.findMany({
    where: { householdId },
    select: { id: true },
  });
  const currentIds = new Set(current.map((student) => student.id));
  const desiredIds = new Set(uniqueIds);
  const toUnassign = [...currentIds].filter((id) => !desiredIds.has(id));
  const toAssign = uniqueIds.filter((id) => !currentIds.has(id));
  if (toUnassign.length > 0) {
    await tx.student.updateMany({
      where: { id: { in: toUnassign } },
      data: { householdId: null },
    });
  }
  if (uniqueIds.length > 0) {
    await tx.student.updateMany({
      where: { id: { in: uniqueIds } },
      data: { householdId },
    });
  }
  return {
    assigned: toAssign.length,
    unassigned: toUnassign.length,
    memberCount: uniqueIds.length,
  };
}

export async function syncHouseholdMembers(
  householdId: string,
  studentIds: string[],
): Promise<HouseholdMemberSummary> {
  return prisma.$transaction((tx) =>
    syncHouseholdMembersInTransaction(tx, householdId, studentIds),
  );
}

export async function createHouseholdWithMembers(
  input: HouseholdInput,
  options: { studentIds?: string[]; syncRoster?: boolean } = {},
): Promise<{ id: string; memberSummary: HouseholdMemberSummary | null }> {
  const uniqueIds = [...new Set(options.studentIds ?? [])];
  return prisma.$transaction(async (tx) => {
    if (options.syncRoster) {
      await assertHouseholdStudentsExist(tx, uniqueIds);
    }
    const household = await tx.household.create({
      data: input,
      select: { id: true },
    });
    const memberSummary = options.syncRoster
      ? await syncHouseholdMembersInTransaction(tx, household.id, uniqueIds)
      : null;
    return { id: household.id, memberSummary };
  });
}

export async function updateHouseholdWithMembers(
  id: string,
  input: HouseholdInput,
  options: { studentIds?: string[]; syncRoster?: boolean } = {},
): Promise<{ memberSummary: HouseholdMemberSummary | null }> {
  const uniqueIds = [...new Set(options.studentIds ?? [])];
  return prisma.$transaction(async (tx) => {
    if (options.syncRoster) {
      await assertHouseholdStudentsExist(tx, uniqueIds);
    }
    await tx.household.update({ where: { id }, data: input });
    const memberSummary = options.syncRoster
      ? await syncHouseholdMembersInTransaction(tx, id, uniqueIds)
      : null;
    return { memberSummary };
  });
}

export function listHouseholdOptions() {
  return prisma.household.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export async function createHousehold(input: HouseholdInput): Promise<string> {
  const household = await prisma.household.create({
    data: input,
    select: { id: true },
  });
  return household.id;
}

export async function getHouseholdById(id: string) {
  return prisma.household.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      contactName: true,
      contactEmail: true,
      contactPhone: true,
      notes: true,
    },
  });
}

export async function updateHousehold(
  id: string,
  input: HouseholdInput,
): Promise<void> {
  await prisma.household.update({ where: { id }, data: input });
}

export async function deleteHousehold(id: string): Promise<void> {
  // Students keep their record — the FK sets householdId null.
  await prisma.household.delete({ where: { id } });
}

// The household a student belongs to, for the record card (members + contact).
export async function getStudentHousehold(studentId: string) {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      household: {
        include: {
          students: {
            orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
            select: { id: true, firstName: true, lastName: true },
          },
        },
      },
    },
  });
  return student?.household ?? null;
}
