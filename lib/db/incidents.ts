import { prisma } from "@/lib/prisma";
import {
  type IncidentSeverity,
  type IncidentStatus,
  type Prisma,
} from "../../prisma/generated/prisma/client";

// Accident book data access. Incidents are optionally tied to a student and a
// location (a visitor or a facility issue has neither); injury detail is
// PHI-adjacent and the whole feature is gated by incidents:view/manage.

export type IncidentData = {
  title: string;
  occurredAt: Date;
  studentId: string | null;
  locationId: string | null;
  severity: IncidentSeverity;
  description: string;
  injuryDescription: string | null;
  treatmentGiven: string | null;
  medicalAttentionRequired: boolean;
  actionsTaken: string | null;
};

export type IncidentListRow = {
  id: string;
  title: string;
  occurredAt: Date;
  severity: IncidentSeverity;
  status: IncidentStatus;
  medicalAttentionRequired: boolean;
  studentId: string | null;
  studentName: string | null;
  locationName: string | null;
  reportedByName: string | null;
};

export type IncidentDetail = {
  id: string;
  title: string;
  occurredAt: Date;
  severity: IncidentSeverity;
  status: IncidentStatus;
  description: string;
  injuryDescription: string | null;
  treatmentGiven: string | null;
  medicalAttentionRequired: boolean;
  actionsTaken: string | null;
  closedAt: Date | null;
  closingNote: string | null;
  createdAt: Date;
  studentId: string | null;
  studentName: string | null;
  locationId: string | null;
  locationName: string | null;
  locationAddress: string | null;
  reportedByName: string | null;
};

export type IncidentListFilter = {
  status?: IncidentStatus;
  severity?: IncidentSeverity;
  locationId?: string;
  query?: string;
};

function buildIncidentWhere(
  filter?: IncidentListFilter,
): Prisma.IncidentWhereInput | undefined {
  const conditions: Prisma.IncidentWhereInput[] = [];
  if (filter?.status) conditions.push({ status: filter.status });
  if (filter?.severity) conditions.push({ severity: filter.severity });
  if (filter?.locationId) {
    conditions.push({ locationId: filter.locationId });
  }
  if (filter?.query) {
    const term = filter.query;
    conditions.push({
      OR: [
        { title: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
        {
          student: {
            is: {
              OR: [
                { firstName: { contains: term, mode: "insensitive" } },
                { lastName: { contains: term, mode: "insensitive" } },
              ],
            },
          },
        },
        {
          location: {
            is: { name: { contains: term, mode: "insensitive" } },
          },
        },
      ],
    });
  }
  return conditions.length > 0 ? { AND: conditions } : undefined;
}

export type IncidentExportRow = {
  id: string;
  occurredAt: Date;
  title: string;
  studentName: string | null;
  locationName: string | null;
  severity: IncidentSeverity;
  status: IncidentStatus;
  medicalAttentionRequired: boolean;
  reportedByName: string | null;
  description: string;
  injuryDescription: string | null;
  treatmentGiven: string | null;
  actionsTaken: string | null;
  closedAt: Date | null;
  closingNote: string | null;
  createdAt: Date;
};

export async function exportIncidents(
  filter?: IncidentListFilter,
): Promise<IncidentExportRow[]> {
  const rows = await prisma.incident.findMany({
    where: buildIncidentWhere(filter),
    orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
    include: {
      student: { select: { firstName: true, lastName: true } },
      location: { select: { name: true } },
      reportedBy: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    occurredAt: row.occurredAt,
    title: row.title,
    studentName: row.student
      ? `${row.student.firstName} ${row.student.lastName}`
      : null,
    locationName: row.location?.name ?? null,
    severity: row.severity,
    status: row.status,
    medicalAttentionRequired: row.medicalAttentionRequired,
    reportedByName: row.reportedBy?.name ?? null,
    description: row.description,
    injuryDescription: row.injuryDescription,
    treatmentGiven: row.treatmentGiven,
    actionsTaken: row.actionsTaken,
    closedAt: row.closedAt,
    closingNote: row.closingNote,
    createdAt: row.createdAt,
  }));
}

export async function listIncidents(
  filter?: IncidentListFilter,
): Promise<IncidentListRow[]> {
  const rows = await prisma.incident.findMany({
    where: buildIncidentWhere(filter),
    orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
    include: {
      student: { select: { firstName: true, lastName: true } },
      location: { select: { name: true } },
      reportedBy: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    occurredAt: row.occurredAt,
    severity: row.severity,
    status: row.status,
    medicalAttentionRequired: row.medicalAttentionRequired,
    studentId: row.studentId,
    studentName: row.student
      ? `${row.student.firstName} ${row.student.lastName}`
      : null,
    locationName: row.location?.name ?? null,
    reportedByName: row.reportedBy?.name ?? null,
  }));
}

export type IncidentSummary = {
  total: number;
  open: number;
  closed: number;
  totalThisMonth: number;
  medicalAttention: number;
  openMedicalAttention: number;
  severity: Record<IncidentSeverity, number>;
  openSeverity: Record<IncidentSeverity, number>;
};

export async function getIncidentSummary(
  now: Date = new Date(),
): Promise<IncidentSummary> {
  const monthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1));
  const incidents = await prisma.incident.findMany({
    select: {
      occurredAt: true,
      severity: true,
      status: true,
      medicalAttentionRequired: true,
    },
  });
  const summary: IncidentSummary = {
    total: incidents.length,
    open: 0,
    closed: 0,
    totalThisMonth: 0,
    medicalAttention: 0,
    openMedicalAttention: 0,
    severity: { MINOR: 0, MODERATE: 0, SERIOUS: 0 },
    openSeverity: { MINOR: 0, MODERATE: 0, SERIOUS: 0 },
  };
  for (const incident of incidents) {
    if (incident.status === "OPEN") {
      summary.open += 1;
      summary.openSeverity[incident.severity] += 1;
    } else {
      summary.closed += 1;
    }
    if (
      incident.occurredAt.getTime() >= monthStart.getTime() &&
      incident.occurredAt.getTime() < monthEnd.getTime()
    ) {
      summary.totalThisMonth += 1;
    }
    if (incident.medicalAttentionRequired) {
      summary.medicalAttention += 1;
      if (incident.status === "OPEN") summary.openMedicalAttention += 1;
    }
    summary.severity[incident.severity] += 1;
  }
  return summary;
}

export function listIncidentLocations(): Promise<
  { id: string; name: string }[]
> {
  return prisma.location.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
}

export async function getIncidentDetail(
  incidentId: string,
): Promise<IncidentDetail | null> {
  const row = await prisma.incident.findUnique({
    where: { id: incidentId },
    include: {
      student: { select: { firstName: true, lastName: true } },
      location: { select: { name: true, address: true } },
      reportedBy: { select: { name: true } },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    occurredAt: row.occurredAt,
    severity: row.severity,
    status: row.status,
    description: row.description,
    injuryDescription: row.injuryDescription,
    treatmentGiven: row.treatmentGiven,
    medicalAttentionRequired: row.medicalAttentionRequired,
    actionsTaken: row.actionsTaken,
    closedAt: row.closedAt,
    closingNote: row.closingNote,
    createdAt: row.createdAt,
    studentId: row.studentId,
    studentName: row.student
      ? `${row.student.firstName} ${row.student.lastName}`
      : null,
    locationId: row.locationId,
    locationName: row.location?.name ?? null,
    locationAddress: row.location?.address ?? null,
    reportedByName: row.reportedBy?.name ?? null,
  };
}

export async function createIncident(
  input: IncidentData & { reportedById: string | null },
): Promise<{ id: string }> {
  const incident = await prisma.incident.create({
    data: {
      title: input.title,
      occurredAt: input.occurredAt,
      studentId: input.studentId,
      locationId: input.locationId,
      severity: input.severity,
      description: input.description,
      injuryDescription: input.injuryDescription,
      treatmentGiven: input.treatmentGiven,
      medicalAttentionRequired: input.medicalAttentionRequired,
      actionsTaken: input.actionsTaken,
      reportedById: input.reportedById,
    },
    select: { id: true },
  });
  return { id: incident.id };
}

export async function updateIncident(
  incidentId: string,
  input: IncidentData,
): Promise<void> {
  await prisma.incident.update({
    where: { id: incidentId },
    data: {
      title: input.title,
      occurredAt: input.occurredAt,
      studentId: input.studentId,
      locationId: input.locationId,
      severity: input.severity,
      description: input.description,
      injuryDescription: input.injuryDescription,
      treatmentGiven: input.treatmentGiven,
      medicalAttentionRequired: input.medicalAttentionRequired,
      actionsTaken: input.actionsTaken,
    },
  });
}

export async function setIncidentStatus(
  incidentId: string,
  status: IncidentStatus,
  closingNote?: string | null,
): Promise<boolean> {
  const note = closingNote?.trim() || null;
  const expectedStatus: IncidentStatus =
    status === "CLOSED" ? "OPEN" : "CLOSED";
  const result = await prisma.incident.updateMany({
    where: { id: incidentId, status: expectedStatus },
    data: {
      status,
      closedAt: status === "CLOSED" ? new Date() : null,
      closingNote: status === "CLOSED" ? note : null,
    },
  });
  return result.count === 1;
}

export async function deleteIncident(incidentId: string): Promise<void> {
  await prisma.incident.delete({ where: { id: incidentId } });
}

// Recent incidents for a student, shown on the student record.
export async function listStudentIncidents(
  studentId: string,
): Promise<IncidentListRow[]> {
  const rows = await prisma.incident.findMany({
    where: { studentId },
    orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
    include: { location: { select: { name: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    occurredAt: row.occurredAt,
    severity: row.severity,
    status: row.status,
    medicalAttentionRequired: row.medicalAttentionRequired,
    studentId: row.studentId,
    studentName: null,
    locationName: row.location?.name ?? null,
    reportedByName: null,
  }));
}

// Count of open incidents, for the sidebar badge.
export async function countOpenIncidents(): Promise<number> {
  return prisma.incident.count({ where: { status: "OPEN" } });
}

export type IncidentFormOption = {
  id: string;
  name: string;
  inactive: boolean;
};

// Student and location choices for the incident form. Edit pages pass their
// currently linked ids so inactive/alumni links stay in the picker and are
// preserved when the report is saved.
export async function listIncidentFormOptions(include?: {
  studentId?: string | null;
  locationId?: string | null;
}): Promise<{
  students: IncidentFormOption[];
  locations: IncidentFormOption[];
}> {
  const studentIds = include?.studentId ? [include.studentId] : [];
  const locationIds = include?.locationId ? [include.locationId] : [];
  const [students, locations] = await Promise.all([
    prisma.student.findMany({
      where: {
        OR: [
          { status: { in: ["ACTIVE", "TRIAL"] } },
          ...(studentIds.length > 0 ? [{ id: { in: studentIds } }] : []),
        ],
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: { id: true, firstName: true, lastName: true, status: true },
    }),
    prisma.location.findMany({
      where: {
        OR: [
          { isActive: true },
          ...(locationIds.length > 0 ? [{ id: { in: locationIds } }] : []),
        ],
      },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, isActive: true },
    }),
  ]);
  return {
    students: students.map((student) => ({
      id: student.id,
      name: `${student.lastName}, ${student.firstName}`,
      inactive: student.status !== "ACTIVE" && student.status !== "TRIAL",
    })),
    locations: locations.map((location) => ({
      id: location.id,
      name: location.name,
      inactive: !location.isActive,
    })),
  };
}
