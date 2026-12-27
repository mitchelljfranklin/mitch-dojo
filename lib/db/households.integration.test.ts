import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createStudent, deleteStudent, getStudent } from "@/lib/db/students";
import {
  createHousehold,
  createHouseholdWithMembers,
  deleteHousehold,
  getHouseholdById,
  getHouseholdConsentSummaries,
  getHouseholdOutstandingBalances,
  getHouseholdPortalLinkStates,
  getStudentHousehold,
  listHouseholds,
  updateHousehold,
  updateHouseholdWithMembers,
} from "@/lib/db/households";
import { listDocuments } from "@/lib/db/agreements";
import {
  createInvoice,
  createMembershipPlan,
  getInvoiceDetail,
  recordPayment,
  voidInvoice,
} from "@/lib/db/memberships";
import {
  createLearnerAccount,
  createLearnerInvite,
  getHouseholdsLearnerAccess,
} from "@/lib/db/learners";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let householdId: string;
let studentId: string;

beforeAll(async () => {
  if (!hasTestDatabase) return;
  householdId = await createHousehold({
    name: `Smiths ${suffix}`,
    contactName: "Pat Smith",
    contactEmail: `smiths-${suffix}@example.com`,
    contactPhone: "0400 111 222",
    notes: null,
  });
  studentId = await createStudent({
    firstName: "Junior",
    lastName: `Smith${suffix}`,
    email: null,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: null,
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
    locationIds: [],
    primaryLocationId: "",
    disciplineIds: [],
    householdId,
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  if (studentId) await deleteStudent(studentId).catch(() => undefined);
  await deleteHousehold(householdId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("households", () => {
  it("lists a household with its members", async () => {
    const households = await listHouseholds();
    const household = households.find((row) => row.id === householdId);
    expect(household).toBeDefined();
    expect(household?.contactEmail).toBe(`smiths-${suffix}@example.com`);
    const member = household?.members.find((row) => row.id === studentId);
    expect(member).toBeDefined();
    expect(member?.status).toBe("ACTIVE");
    expect(member?.beltName).toBeNull();
    expect(member?.primaryLocationName).toBeNull();
  });

  it("persists household notes on create, update, preserve and clear", async () => {
    await updateHousehold(householdId, {
      name: `Smiths ${suffix}`,
      contactName: "Pat Smith",
      contactEmail: `smiths-${suffix}@example.com`,
      contactPhone: "0400 111 222",
      notes: "Pickup at the side gate",
    });
    const households = await listHouseholds();
    const household = households.find((row) => row.id === householdId);
    expect(household?.notes).toBe("Pickup at the side gate");

    // Updating contact details without changing notes preserves the note.
    await updateHousehold(householdId, {
      name: `Smiths ${suffix}`,
      contactName: "Pat Smith",
      contactEmail: `smiths-${suffix}@example.com`,
      contactPhone: "0400 333 444",
      notes: "Pickup at the side gate",
    });
    expect((await getHouseholdById(householdId))?.notes).toBe(
      "Pickup at the side gate",
    );

    // Clearing the notes stores null.
    await updateHousehold(householdId, {
      name: `Smiths ${suffix}`,
      contactName: "Pat Smith",
      contactEmail: `smiths-${suffix}@example.com`,
      contactPhone: "0400 333 444",
      notes: null,
    });
    expect((await getHouseholdById(householdId))?.notes).toBeNull();
    await updateHousehold(householdId, {
      name: `Smiths ${suffix}`,
      contactName: "Pat Smith",
      contactEmail: `smiths-${suffix}@example.com`,
      contactPhone: "0400 333 444",
      notes: "Pickup at the front desk",
    });
  });

  it("summarises consent across enabled documents and active/trial members only", async () => {
    const documents = await listDocuments(true);
    const inactiveId = await createStudent({
      firstName: "Former",
      lastName: `Smith${suffix}`,
      email: null,
      phone: null,
      dateOfBirth: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
      guardianName: null,
      guardianEmail: null,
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
      status: "INACTIVE",
      notes: null,
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [],
      householdId,
    });
    try {
      const summaries = await getHouseholdConsentSummaries([
        { id: householdId, memberIds: [studentId, inactiveId] },
      ]);
      const summary = summaries.get(householdId);
      expect(summary?.total).toBe(documents.length);
      expect(summary?.signed).toBe(0);
      expect(summary?.unsigned).toBe(documents.length);
      expect(summary?.current).toBe(false);
    } finally {
      await deleteStudent(inactiveId).catch(() => undefined);
    }
  });

  it("has no outstanding balance or portal link for a fresh household", async () => {
    const balances = await getHouseholdOutstandingBalances([householdId]);
    expect(balances.get(householdId) ?? 0).toBe(0);
    const links = await getHouseholdPortalLinkStates([householdId]);
    expect(links.has(householdId)).toBe(false);
  });

  it("sums positive OPEN balances and excludes PAID and VOID invoices", async () => {
    const plan = await createMembershipPlan({
      name: `Household Plan ${suffix}`,
      description: null,
      planType: "ITEM",
      billingPeriod: null,
      priceCents: 10000,
    });
    try {
      const openInvoice = await createInvoice({
        studentId,
        planId: plan.id,
        issueDate: new Date(),
        dueDate: new Date(),
        notes: null,
      });
      const partialInvoice = await createInvoice({
        studentId,
        planId: plan.id,
        issueDate: new Date(),
        dueDate: new Date(),
        notes: null,
      });
      await recordPayment({
        invoiceId: partialInvoice.id,
        amountCents: 4000,
        method: "CASH",
        paidAt: new Date(),
        reference: null,
        recordedById: null,
      });
      const paidInvoice = await createInvoice({
        studentId,
        planId: plan.id,
        issueDate: new Date(),
        dueDate: new Date(),
        notes: null,
      });
      const paidDetailBefore = await getInvoiceDetail(paidInvoice.id);
      await recordPayment({
        invoiceId: paidInvoice.id,
        amountCents: paidDetailBefore!.financials.balanceCents,
        method: "CASH",
        paidAt: new Date(),
        reference: null,
        recordedById: null,
      });
      const voidedInvoice = await createInvoice({
        studentId,
        planId: plan.id,
        issueDate: new Date(),
        dueDate: new Date(),
        notes: null,
      });
      await voidInvoice(voidedInvoice.id);

      const openDetail = await getInvoiceDetail(openInvoice.id);
      const partialDetail = await getInvoiceDetail(partialInvoice.id);
      const balances = await getHouseholdOutstandingBalances([householdId]);
      expect(balances.get(householdId)).toBe(
        openDetail!.financials.balanceCents +
          partialDetail!.financials.balanceCents,
      );
      const paidDetail = await getInvoiceDetail(paidInvoice.id);
      expect(paidDetail?.status).toBe("PAID");
      expect(paidDetail?.financials.balanceCents).toBe(0);
    } finally {
      await prisma.invoice
        .deleteMany({ where: { studentId, planId: plan.id } })
        .catch(() => undefined);
      await prisma.membershipPlan
        .delete({ where: { id: plan.id } })
        .catch(() => undefined);
    }
  });

  it("reports active vs expired household portal links", async () => {
    const now = new Date("2026-01-01T12:00:00.000Z");
    try {
      await prisma.portalToken.create({
        data: {
          householdId,
          tokenHash: `expired-${suffix}`,
          expiresAt: new Date("2026-01-01T00:00:00.000Z"),
          createdAt: new Date("2025-12-01T00:00:00.000Z"),
        },
      });
      let states = await getHouseholdPortalLinkStates([householdId], now);
      expect(states.get(householdId)?.active).toBe(false);

      await prisma.portalToken.create({
        data: {
          householdId,
          tokenHash: `active-${suffix}`,
          expiresAt: new Date("2026-02-01T00:00:00.000Z"),
          createdAt: new Date("2025-12-31T00:00:00.000Z"),
        },
      });
      states = await getHouseholdPortalLinkStates([householdId], now);
      expect(states.get(householdId)?.active).toBe(true);
    } finally {
      await prisma.portalToken
        .deleteMany({ where: { householdId } })
        .catch(() => undefined);
    }
  });

  it("batches household learner access (accounts and pending invites)", async () => {
    const account = await createLearnerAccount({
      email: `guardian-${suffix}@example.com`,
      name: "Household Guardian",
    });
    const invite = await createLearnerInvite({
      email: `pending-${suffix}@example.com`,
      name: "Pending Guardian",
      householdId,
      createdById: null,
    });
    try {
      await prisma.learnerAccountHousehold.create({
        data: { accountId: account.id, householdId },
      });
      const batched = await getHouseholdsLearnerAccess([
        householdId,
        "missing-household",
      ]);
      const summary = batched.get(householdId);
      expect(summary?.accounts.map((row) => row.email)).toContain(
        `guardian-${suffix}@example.com`,
      );
      expect(summary?.pendingInvite?.email).toBe(
        `pending-${suffix}@example.com`,
      );
      const single = (await getHouseholdsLearnerAccess([householdId])).get(
        householdId,
      ) ?? {
        accounts: [],
        pendingInvite: null,
      };
      expect(single.accounts).toHaveLength(summary?.accounts.length ?? 0);
      expect(single.pendingInvite?.id).toBe(summary?.pendingInvite?.id);
      expect(batched.get("missing-household")).toEqual({
        accounts: [],
        pendingInvite: null,
      });
    } finally {
      await prisma.learnerInvite
        .deleteMany({ where: { id: invite.inviteId } })
        .catch(() => undefined);
      await prisma.learnerAccount
        .delete({ where: { id: account.id } })
        .catch(() => undefined);
    }
  });

  it("exposes the household from the student record", async () => {
    const household = await getStudentHousehold(studentId);
    expect(household?.name).toBe(`Smiths ${suffix}`);
    expect(household?.students).toHaveLength(1);
  });

  it("unassigns members when the household is deleted", async () => {
    await deleteHousehold(householdId);
    const student = await getStudent(studentId);
    expect(student?.householdId).toBeNull();
    // Recreate so afterAll has something to clean up if needed.
    householdId = await createHousehold({
      name: `Smiths recreated ${suffix}`,
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      notes: null,
    });
  });
});

describe.skipIf(!hasTestDatabase)("atomic household membership writes", () => {
  it("creates and updates household rosters atomically and rolls back invalid student ids", async () => {
    const atomicStudent = await prisma.student.create({
      data: {
        firstName: "Atomic",
        lastName: `Member${suffix}`,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    try {
      const created = await createHouseholdWithMembers(
        {
          name: `Atomic Family ${suffix}`,
          contactName: null,
          contactEmail: null,
          contactPhone: null,
          notes: null,
        },
        { studentIds: [atomicStudent.id], syncRoster: true },
      );
      expect(created.memberSummary).toEqual({
        assigned: 1,
        unassigned: 0,
        memberCount: 1,
      });
      expect((await getStudent(atomicStudent.id))?.householdId).toBe(
        created.id,
      );

      const orphanName = `Orphan Family ${suffix}`;
      await expect(
        createHouseholdWithMembers(
          {
            name: orphanName,
            contactName: null,
            contactEmail: null,
            contactPhone: null,
            notes: null,
          },
          { studentIds: ["missing-student"], syncRoster: true },
        ),
      ).rejects.toThrow("no longer exist");
      expect(
        await prisma.household.count({ where: { name: orphanName } }),
      ).toBe(0);

      await expect(
        updateHouseholdWithMembers(
          created.id,
          {
            name: `Should Not Persist ${suffix}`,
            contactName: null,
            contactEmail: null,
            contactPhone: null,
            notes: null,
          },
          { studentIds: ["missing-student"], syncRoster: true },
        ),
      ).rejects.toThrow("no longer exist");
      const unchanged = await getHouseholdById(created.id);
      expect(unchanged?.name).toBe(`Atomic Family ${suffix}`);
      expect((await getStudent(atomicStudent.id))?.householdId).toBe(
        created.id,
      );

      const updated = await updateHouseholdWithMembers(
        created.id,
        {
          name: `Atomic Family Updated ${suffix}`,
          contactName: null,
          contactEmail: null,
          contactPhone: null,
          notes: null,
        },
        { studentIds: [], syncRoster: true },
      );
      expect(updated.memberSummary).toEqual({
        assigned: 0,
        unassigned: 1,
        memberCount: 0,
      });
      expect((await getStudent(atomicStudent.id))?.householdId).toBeNull();
      expect((await getHouseholdById(created.id))?.name).toBe(
        `Atomic Family Updated ${suffix}`,
      );
      await deleteHousehold(created.id);
    } finally {
      await prisma.student
        .delete({ where: { id: atomicStudent.id } })
        .catch(() => undefined);
      await prisma.household.deleteMany({
        where: { name: { contains: suffix } },
      });
    }
  });
});
