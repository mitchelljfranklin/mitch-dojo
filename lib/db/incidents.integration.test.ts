import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createStudent, deleteStudent } from "@/lib/db/students";
import { createLocation, deleteLocation } from "@/lib/db/locations";
import {
  countOpenIncidents,
  createIncident,
  deleteIncident,
  exportIncidents,
  getIncidentDetail,
  getIncidentSummary,
  listIncidentFormOptions,
  listIncidents,
  listStudentIncidents,
  setIncidentStatus,
  updateIncident,
} from "@/lib/db/incidents";
import {
  AUDIT_ACTIONS,
  listAuditTrailForEntity,
  logSystemAudit,
} from "@/lib/db/audit";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let studentId: string;
let incidentId: string;
let inactiveLocationId: string;
let inactiveStudentId: string;

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const location = await createLocation({
    name: `Incident Dojo ${suffix}`,
    address: "4 Riverwalk Avenue, Testville",
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 75,
  });
  locationId = location.id;
  studentId = await createStudent({
    firstName: "Incident",
    lastName: `Kid${suffix}`,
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
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [],
  });
  const inactiveLocation = await createLocation({
    name: `Inactive Incident Dojo ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: false,
    sortOrder: 76,
  });
  inactiveLocationId = inactiveLocation.id;
  inactiveStudentId = await createStudent({
    firstName: "Former",
    lastName: `Kid${suffix}`,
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
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [],
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  if (incidentId) {
    await prisma.auditLog
      .deleteMany({ where: { entityType: "Incident", entityId: incidentId } })
      .catch(() => undefined);
    await prisma.incident
      .delete({ where: { id: incidentId } })
      .catch(() => undefined);
  }
  if (studentId) await deleteStudent(studentId).catch(() => undefined);
  if (inactiveStudentId) {
    await deleteStudent(inactiveStudentId).catch(() => undefined);
  }
  await deleteLocation(locationId).catch(() => undefined);
  if (inactiveLocationId) {
    await deleteLocation(inactiveLocationId).catch(() => undefined);
  }
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("incidents", () => {
  it("creates an incident and reads it back", async () => {
    const created = await createIncident({
      title: `Sprain ${suffix}`,
      occurredAt: new Date("2026-09-01T00:00:00.000Z"),
      studentId,
      locationId,
      severity: "MODERATE",
      description: "Landed awkwardly during sparring.",
      injuryDescription: "Swollen ankle",
      treatmentGiven: "Ice and elevation",
      medicalAttentionRequired: false,
      actionsTaken: null,
      reportedById: null,
    });
    incidentId = created.id;

    const detail = await getIncidentDetail(incidentId);
    expect(detail?.title).toBe(`Sprain ${suffix}`);
    expect(detail?.severity).toBe("MODERATE");
    expect(detail?.status).toBe("OPEN");
    expect(detail?.studentName).toBe(`Incident Kid${suffix}`);
    expect(detail?.locationName).toBe(`Incident Dojo ${suffix}`);
    expect(detail?.locationAddress).toBe("4 Riverwalk Avenue, Testville");
    expect(detail?.closedAt).toBeNull();
    expect(detail?.closingNote).toBeNull();
  });

  it("lists incidents and student/form options", async () => {
    const all = await listIncidents();
    expect(all.some((row) => row.id === incidentId)).toBe(true);

    const mine = await listStudentIncidents(studentId);
    expect(mine.some((row) => row.id === incidentId)).toBe(true);

    const options = await listIncidentFormOptions();
    expect(options.students.some((student) => student.id === studentId)).toBe(
      true,
    );
    expect(
      options.locations.some((location) => location.id === locationId),
    ).toBe(true);
  });

  it("includes only currently linked inactive options for edit", async () => {
    const defaults = await listIncidentFormOptions();
    expect(
      defaults.students.some((student) => student.id === inactiveStudentId),
    ).toBe(false);
    expect(
      defaults.locations.some((location) => location.id === inactiveLocationId),
    ).toBe(false);

    const editOptions = await listIncidentFormOptions({
      studentId: inactiveStudentId,
      locationId: inactiveLocationId,
    });
    expect(
      editOptions.students.find((student) => student.id === inactiveStudentId),
    ).toMatchObject({ inactive: true });
    expect(
      editOptions.locations.find(
        (location) => location.id === inactiveLocationId,
      ),
    ).toMatchObject({ inactive: true });
    expect(
      editOptions.students.find((student) => student.id === studentId),
    ).toMatchObject({ inactive: false });
    expect(
      editOptions.locations.find((location) => location.id === locationId),
    ).toMatchObject({ inactive: false });
  });

  it("updates the report", async () => {
    await updateIncident(incidentId, {
      title: `Wrist sprain ${suffix}`,
      occurredAt: new Date("2026-09-02T00:00:00.000Z"),
      studentId,
      locationId,
      severity: "SERIOUS",
      description: "Updated description.",
      injuryDescription: null,
      treatmentGiven: null,
      medicalAttentionRequired: true,
      actionsTaken: "Referred to doctor",
    });
    const detail = await getIncidentDetail(incidentId);
    expect(detail?.title).toBe(`Wrist sprain ${suffix}`);
    expect(detail?.severity).toBe("SERIOUS");
    expect(detail?.medicalAttentionRequired).toBe(true);
  });

  it("filters by severity, location and search, and exports full fields", async () => {
    const bySeverity = await listIncidents({ severity: "SERIOUS" });
    expect(bySeverity.some((row) => row.id === incidentId)).toBe(true);
    const byOtherSeverity = await listIncidents({ severity: "MINOR" });
    expect(byOtherSeverity.some((row) => row.id === incidentId)).toBe(false);
    const byLocation = await listIncidents({ locationId });
    expect(byLocation.some((row) => row.id === incidentId)).toBe(true);
    const byQuery = await listIncidents({ query: `Wrist sprain ${suffix}` });
    expect(byQuery.some((row) => row.id === incidentId)).toBe(true);

    const exported = await exportIncidents({ severity: "SERIOUS" });
    const exportedRow = exported.find((row) => row.id === incidentId);
    expect(exportedRow?.description).toBe("Updated description.");
    expect(exportedRow?.actionsTaken).toBe("Referred to doctor");

    const summary = await getIncidentSummary();
    expect(summary.total).toBeGreaterThanOrEqual(1);
    expect(summary.open).toBeGreaterThanOrEqual(1);
    expect(summary.severity.SERIOUS).toBeGreaterThanOrEqual(1);
  });

  it("returns an audit timeline for the incident", async () => {
    await logSystemAudit(AUDIT_ACTIONS.UPDATE_INCIDENT, "Incident", incidentId);
    const trail = await listAuditTrailForEntity("Incident", incidentId);
    expect(
      trail.some((entry) => entry.action === AUDIT_ACTIONS.UPDATE_INCIDENT),
    ).toBe(true);
    expect(trail.every((entry) => entry.label.length > 0)).toBe(true);
  });

  it("closes with a closing note, reopens, counts, and filters", async () => {
    expect(
      await setIncidentStatus(incidentId, "CLOSED", "Follow-up complete"),
    ).toBe(true);
    expect(
      await setIncidentStatus(incidentId, "CLOSED", "Should not overwrite"),
    ).toBe(false);
    let detail = await getIncidentDetail(incidentId);
    expect(detail?.status).toBe("CLOSED");
    expect(detail?.closedAt).not.toBeNull();
    expect(detail?.closingNote).toBe("Follow-up complete");

    const closedExport = await exportIncidents({ status: "CLOSED" });
    const closedRow = closedExport.find((row) => row.id === incidentId);
    expect(closedRow?.closingNote).toBe("Follow-up complete");

    const closed = await listIncidents({ status: "CLOSED" });
    expect(closed.some((row) => row.id === incidentId)).toBe(true);
    const open = await listIncidents({ status: "OPEN" });
    expect(open.some((row) => row.id === incidentId)).toBe(false);

    const openCountBefore = await countOpenIncidents();
    expect(await setIncidentStatus(incidentId, "OPEN")).toBe(true);
    expect(await setIncidentStatus(incidentId, "OPEN")).toBe(false);
    detail = await getIncidentDetail(incidentId);
    expect(detail?.status).toBe("OPEN");
    expect(detail?.closedAt).toBeNull();
    expect(detail?.closingNote).toBeNull();
    const reopenedExport = await exportIncidents({ status: "OPEN" });
    expect(
      reopenedExport.find((row) => row.id === incidentId)?.closingNote,
    ).toBeNull();
    expect(await countOpenIncidents()).toBe(openCountBefore + 1);
  });

  it("deletes the report", async () => {
    await deleteIncident(incidentId);
    expect(await getIncidentDetail(incidentId)).toBeNull();
    incidentId = "";
  });
});
