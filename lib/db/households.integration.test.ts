import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createStudent, deleteStudent, getStudent } from "@/lib/db/students";
import {
  createHousehold,
  deleteHousehold,
  getHouseholdConsentSummaries,
  getHouseholdOutstandingBalances,
  getHouseholdPortalLinkStates,
  getStudentHousehold,
  listHouseholds,
  updateHousehold,
} from "@/lib/db/households";
import { listDocuments } from "@/lib/db/agreements";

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

  it("persists household notes on create and update", async () => {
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
  });

  it("summarises consent across enabled documents and members", async () => {
    const documents = await listDocuments(true);
    const summaries = await getHouseholdConsentSummaries([
      { id: householdId, memberIds: [studentId] },
    ]);
    const summary = summaries.get(householdId);
    expect(summary?.total).toBe(documents.length);
    expect(summary?.signed).toBe(0);
    expect(summary?.unsigned).toBe(documents.length);
    expect(summary?.current).toBe(false);
  });

  it("has no outstanding balance or portal link for a fresh household", async () => {
    const balances = await getHouseholdOutstandingBalances([householdId]);
    expect(balances.get(householdId) ?? 0).toBe(0);
    const links = await getHouseholdPortalLinkStates([householdId]);
    expect(links.has(householdId)).toBe(false);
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
