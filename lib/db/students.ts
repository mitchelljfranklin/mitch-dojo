import {
  type Prisma,
  type StudentStatus,
} from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { storage } from "@/lib/storage";
import { atRiskStudentWhere, AT_RISK_WINDOW_DAYS } from "@/lib/db/retention";
import { localMonthStart } from "@/lib/calendar-date";
import { reconcileTrialStageForStatus } from "@/lib/trial-status";
import { type StudentInput, type StudentSegment } from "@/lib/schemas/student";

export const STUDENT_SORTS = {
  name: "Name (A–Z)",
  "name-desc": "Name (Z–A)",
  newest: "Newest",
  oldest: "Oldest joined",
} as const;

export type StudentSort = keyof typeof STUDENT_SORTS;

export function parseStudentSort(
  value: string | undefined | null,
): StudentSort {
  return value === "name-desc" || value === "newest" || value === "oldest"
    ? value
    : "name";
}

const DEFAULT_PAGE_SIZE = 25;

function studentOrderBy(
  sort: StudentSort | undefined,
): Prisma.StudentOrderByWithRelationInput[] {
  const nameAsc: Prisma.StudentOrderByWithRelationInput[] = [
    { lastName: "asc" },
    { firstName: "asc" },
  ];
  const nameDesc: Prisma.StudentOrderByWithRelationInput[] = [
    { lastName: "desc" },
    { firstName: "desc" },
  ];

  switch (sort) {
    case "name-desc":
      return nameDesc;
    case "newest":
      return [{ joinedAt: "desc" }];
    case "oldest":
      return [{ joinedAt: "asc" }];
    default:
      return nameAsc;
  }
}

export async function getStudentStatusCounts(): Promise<
  Record<StudentStatus, number>
> {
  const grouped = await prisma.student.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  const counts: Record<StudentStatus, number> = {
    TRIAL: 0,
    ACTIVE: 0,
    INACTIVE: 0,
    ALUMNI: 0,
  };
  for (const row of grouped) {
    counts[row.status] = row._count._all;
  }
  return counts;
}

export async function countActiveStudentsJoinedThisMonth(
  now: Date = new Date(),
): Promise<number> {
  const monthStart = localMonthStart(now);
  return prisma.student.count({
    where: { status: "ACTIVE", joinedAt: { gte: monthStart } },
  });
}

export type StudentListFilters = {
  query?: string;
  status?: StudentStatus;
  locationId?: string;
  disciplineId?: string;
  segment?: StudentSegment;
  sort?: StudentSort;
  page?: number;
  pageSize?: number;
  now?: Date;
};

export type StudentSegmentCounts = {
  all: number;
  active: number;
  trial: number;
  newThisMonth: number;
  atRisk: number;
};

function startOfCurrentMonth(now: Date = new Date()): Date {
  return localMonthStart(now);
}

export async function getStudentSegmentCounts(
  now: Date = new Date(),
): Promise<StudentSegmentCounts> {
  const monthStart = startOfCurrentMonth(now);
  const [all, active, trial, newThisMonth, atRisk] = await Promise.all([
    prisma.student.count(),
    prisma.student.count({ where: { status: "ACTIVE" } }),
    prisma.student.count({ where: { status: "TRIAL" } }),
    prisma.student.count({ where: { joinedAt: { gte: monthStart } } }),
    prisma.student.count({
      where: atRiskStudentWhere(now, AT_RISK_WINDOW_DAYS),
    }),
  ]);
  return { all, active, trial, newThisMonth, atRisk };
}

// Shared where-clause builder for the list, segment counts and CSV export so
// the filtered table and the exported file always describe the same set.
export function buildStudentWhere(
  filters?: StudentListFilters,
  now: Date = filters?.now ?? new Date(),
): Prisma.StudentWhereInput {
  const conditions: Prisma.StudentWhereInput[] = [];

  if (filters?.query) {
    const term = filters.query;
    conditions.push({
      OR: [
        { firstName: { contains: term, mode: "insensitive" } },
        { lastName: { contains: term, mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
        { phone: { contains: term, mode: "insensitive" } },
      ],
    });
  }

  if (filters?.status) {
    conditions.push({ status: filters.status });
  }

  if (filters?.locationId) {
    conditions.push({
      locations: { some: { locationId: filters.locationId } },
    });
  }

  if (filters?.disciplineId) {
    conditions.push({
      disciplines: { some: { disciplineId: filters.disciplineId } },
    });
  }

  switch (filters?.segment) {
    case "active":
      conditions.push({ status: "ACTIVE" });
      break;
    case "trial":
      conditions.push({ status: "TRIAL" });
      break;
    case "new":
      conditions.push({ joinedAt: { gte: startOfCurrentMonth(now) } });
      break;
    case "at-risk":
      conditions.push(atRiskStudentWhere(now, AT_RISK_WINDOW_DAYS));
      break;
    default:
      break;
  }

  return conditions.length > 0 ? { AND: conditions } : {};
}

export type StudentListItem = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  status: StudentStatus;
  joinedAt: Date;
  photoKey: string | null;
  primaryLocationName: string | null;
  locationCount: number;
  disciplineNames: string[];
  beltName: string | null;
  beltColorHex: string | null;
};

export type StudentListResult = {
  students: StudentListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export async function listInvoiceableStudents(): Promise<
  {
    id: string;
    firstName: string;
    lastName: string;
    activePlan: { id: string; name: string; priceCents: number } | null;
  }[]
> {
  const students = await prisma.student.findMany({
    where: { status: { in: ["ACTIVE", "TRIAL"] } },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      enrollments: {
        where: { status: "ACTIVE" },
        orderBy: [{ startDate: "desc" }],
        take: 1,
        select: {
          plan: { select: { id: true, name: true, priceCents: true } },
        },
      },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  return students.map((student) => ({
    id: student.id,
    firstName: student.firstName,
    lastName: student.lastName,
    activePlan: student.enrollments[0]?.plan ?? null,
  }));
}

export async function listStudents(
  filters?: StudentListFilters,
): Promise<StudentListResult> {
  const where = buildStudentWhere(filters, filters?.now);

  const page = filters?.page ?? 1;
  const pageSize = filters?.pageSize ?? DEFAULT_PAGE_SIZE;

  const [rows, totalCount] = await Promise.all([
    prisma.student.findMany({
      where,
      take: pageSize,
      skip: (page - 1) * pageSize,
      orderBy: studentOrderBy(filters?.sort),
      include: {
        locations: { include: { location: true } },
        disciplines: {
          include: { discipline: { select: { name: true } } },
          orderBy: { discipline: { name: "asc" } },
        },
        belts: {
          orderBy: [
            { awardedAt: "desc" },
            { beltRangeEntry: { order: "desc" } },
          ],
          take: 1,
          include: {
            beltRangeEntry: { select: { name: true, colorHex: true } },
          },
        },
      },
    }),
    prisma.student.count({ where }),
  ]);

  const students: StudentListItem[] = rows.map((student) => {
    const latestBelt = student.belts[0];
    return {
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      email: student.email,
      phone: student.phone,
      status: student.status,
      joinedAt: student.joinedAt,
      photoKey: student.photoKey,
      primaryLocationName:
        student.locations.find((link) => link.isPrimary)?.location.name ??
        student.locations[0]?.location.name ??
        null,
      locationCount: student.locations.length,
      disciplineNames: student.disciplines.map((link) => link.discipline.name),
      beltName:
        latestBelt?.beltName ?? latestBelt?.beltRangeEntry?.name ?? null,
      beltColorHex:
        latestBelt?.colorHex ?? latestBelt?.beltRangeEntry?.colorHex ?? null,
    };
  });

  return { students, totalCount, page, pageSize };
}

export type StudentDetail = Awaited<ReturnType<typeof getStudent>>;

export async function getStudent(id: string) {
  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      locations: { include: { location: true } },
      disciplines: { include: { discipline: true } },
    },
  });
  return student;
}

// Replaces all location links for a student in one transaction and enforces
// the "exactly one primary" rule at the data layer.
export async function setStudentLocations(
  studentId: string,
  locationIds: string[],
  primaryLocationId: string,
): Promise<void> {
  if (!locationIds.includes(primaryLocationId)) {
    throw new Error(
      "The primary location must be one of the assigned locations.",
    );
  }

  await prisma.$transaction([
    prisma.studentLocation.deleteMany({ where: { studentId } }),
    prisma.studentLocation.createMany({
      data: locationIds.map((locationId) => ({
        studentId,
        locationId,
        isPrimary: locationId === primaryLocationId,
      })),
    }),
  ]);
}

export async function createStudent(input: StudentInput): Promise<string> {
  const initialTrialStage = reconcileTrialStageForStatus({
    status: input.status,
    trialStage: null,
    convertedAt: null,
  });
  const student = await prisma.student.create({
    data: {
      ...initialTrialStage,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone,
      dateOfBirth: input.dateOfBirth,
      addressLine: input.addressLine,
      city: input.city,
      state: input.state,
      postcode: input.postcode,
      country: input.country,
      emergencyContactName: input.emergencyContactName,
      emergencyContactPhone: input.emergencyContactPhone,
      guardianName: input.guardianName,
      guardianEmail: input.guardianEmail,
      guardianPhone: input.guardianPhone,
      guardianRelationship: input.guardianRelationship ?? null,
      householdId: input.householdId ?? null,
      medicalMedications: input.medicalMedications,
      medicalConditions: input.medicalConditions,
      medicalInjuries: input.medicalInjuries,
      status: input.status,
      notes: input.notes,
      locations: {
        create: input.locationIds.map((locationId) => ({
          locationId,
          isPrimary: locationId === input.primaryLocationId,
        })),
      },
      disciplines: {
        create: input.disciplineIds.map((disciplineId) => ({
          disciplineId,
        })),
      },
    },
    select: { id: true },
  });
  return student.id;
}

export async function updateStudent(
  studentId: string,
  input: StudentInput,
): Promise<void> {
  const {
    locationIds,
    primaryLocationId,
    disciplineIds,
    householdId,
    ...fields
  } = input;

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "students" WHERE "id" = ${studentId} FOR UPDATE`;
    const current = await tx.student.findUniqueOrThrow({
      where: { id: studentId },
      select: { trialStage: true, convertedAt: true },
    });
    const trialPatch = reconcileTrialStageForStatus({
      status: fields.status,
      trialStage: current.trialStage,
      convertedAt: current.convertedAt,
    });
    await tx.student.update({
      where: { id: studentId },
      data: { ...fields, ...trialPatch, householdId: householdId ?? null },
    });
    await tx.studentLocation.deleteMany({ where: { studentId } });
    await tx.studentLocation.createMany({
      data: locationIds.map((locationId) => ({
        studentId,
        locationId,
        isPrimary: locationId === primaryLocationId,
      })),
    });
    // Discipline links are replaced wholesale, but each carries the prior-
    // trainings credit from first-belt promotions — recreating them without
    // it would silently zero the student's progression counter. Carry the
    // existing credit across for retained disciplines (0 for newly added).
    const existingLinks = await tx.studentDiscipline.findMany({
      where: { studentId },
      select: { disciplineId: true, trainingsCredit: true },
    });
    const creditByDiscipline = new Map(
      existingLinks.map((link) => [link.disciplineId, link.trainingsCredit]),
    );
    await tx.studentDiscipline.deleteMany({ where: { studentId } });
    if (disciplineIds.length > 0) {
      await tx.studentDiscipline.createMany({
        data: disciplineIds.map((disciplineId) => ({
          studentId,
          disciplineId,
          trainingsCredit: creditByDiscipline.get(disciplineId) ?? 0,
        })),
      });
    }
  });
}

// Discipline ids where the student already holds an awarded belt row. Used by
// the edit form to warn before unlinking a discipline whose history must stay
// intact.
export async function getStudentBeltHistoryDisciplineIds(
  studentId: string,
): Promise<string[]> {
  const belts = await prisma.studentBelt.findMany({
    where: { studentId, beltRangeEntryId: { not: null } },
    select: { beltRangeEntry: { select: { disciplineId: true } } },
  });
  return [
    ...new Set(
      belts
        .map((belt) => belt.beltRangeEntry?.disciplineId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
}

export async function updateStudentStatus(
  studentId: string,
  status: StudentStatus,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "students" WHERE "id" = ${studentId} FOR UPDATE`;
    const current = await tx.student.findUniqueOrThrow({
      where: { id: studentId },
      select: { trialStage: true, convertedAt: true },
    });
    const trialPatch = reconcileTrialStageForStatus({
      status,
      trialStage: current.trialStage,
      convertedAt: current.convertedAt,
    });
    await tx.student.update({
      where: { id: studentId },
      data: { status, ...trialPatch },
    });
  });
}

export async function updateStudentsStatus(
  studentIds: string[],
  status: StudentStatus,
): Promise<void> {
  if (studentIds.length === 0) return;
  const sortedIds = [...new Set(studentIds)].sort();
  await prisma.$transaction(async (tx) => {
    for (const id of sortedIds) {
      await tx.$queryRaw`SELECT "id" FROM "students" WHERE "id" = ${id} FOR UPDATE`;
    }
    const students = await tx.student.findMany({
      where: { id: { in: sortedIds } },
      select: { id: true, trialStage: true, convertedAt: true },
    });
    for (const student of students) {
      const trialPatch = reconcileTrialStageForStatus({
        status,
        trialStage: student.trialStage,
        convertedAt: student.convertedAt,
      });
      await tx.student.update({
        where: { id: student.id },
        data: { status, ...trialPatch },
      });
    }
  });
}

// Bulk discipline assignment for the students list: links every given
// discipline to every given student, skipping pairs that already exist.
// Returns how many links were actually created.
export async function bulkAssignDisciplines(
  studentIds: string[],
  disciplineIds: string[],
): Promise<number> {
  if (studentIds.length === 0 || disciplineIds.length === 0) {
    return 0;
  }
  const existing = await prisma.studentDiscipline.findMany({
    where: {
      studentId: { in: studentIds },
      disciplineId: { in: disciplineIds },
    },
    select: { studentId: true, disciplineId: true },
  });
  const existingPairs = new Set(
    existing.map((row) => `${row.studentId}:${row.disciplineId}`),
  );
  const data = studentIds
    .flatMap((studentId) =>
      disciplineIds.map((disciplineId) => ({ studentId, disciplineId })),
    )
    .filter(
      (pair) => !existingPairs.has(`${pair.studentId}:${pair.disciplineId}`),
    );
  if (data.length === 0) {
    return 0;
  }
  await prisma.studentDiscipline.createMany({ data });
  return data.length;
}

export async function setStudentPhoto(
  studentId: string,
  photoKey: string | null,
): Promise<void> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { photoKey: true },
  });
  await prisma.student.update({ where: { id: studentId }, data: { photoKey } });
  if (student?.photoKey && student.photoKey !== photoKey) {
    await storage.delete(student.photoKey).catch(() => undefined);
  }
}

export type DeletedStudentSummary = {
  firstName: string;
  lastName: string;
};

// Deletes the student plus their storage files (photo, attachments).
export async function deleteStudent(
  studentId: string,
): Promise<DeletedStudentSummary | null> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { firstName: true, lastName: true, photoKey: true },
  });
  const attachments = await prisma.attachment.findMany({
    where: { entityType: "Student", entityId: studentId },
    select: { storageKey: true },
  });

  // Attachment rows are polymorphic (no FK), so they must be deleted
  // explicitly — otherwise they survive with a dangling entityId and keep
  // their storageKey in the orphan sweep's referenced set forever.
  await prisma.$transaction(async (tx) => {
    await tx.attachment.deleteMany({
      where: { entityType: "Student", entityId: studentId },
    });
    await tx.student.delete({ where: { id: studentId } });
  });

  const keys = [
    ...(student?.photoKey ? [student.photoKey] : []),
    ...attachments.map((attachment) => attachment.storageKey),
  ];
  for (const key of keys) {
    await storage.delete(key).catch(() => undefined);
  }
  return student
    ? { firstName: student.firstName, lastName: student.lastName }
    : null;
}

export type ImportStudentMatch =
  | { status: "found"; studentId: string; name: string }
  | { status: "not_found" }
  | { status: "ambiguous" }
  | { status: "not_at_location" };

// Resolves a CSV import row's student: by email (school-wide) or by
// first+last name. When a locationId is provided (attendance import),
// matching is scoped to that location's roster. Belt history import omits
// locationId since rank is discipline-wide, not location-scoped.
export async function findStudentForImport(
  input: { email?: string; firstName?: string; lastName?: string },
  locationId?: string,
): Promise<ImportStudentMatch> {
  if (input.email) {
    const student = await prisma.student.findUnique({
      where: { email: input.email.toLowerCase() },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        locations: { select: { locationId: true } },
      },
    });
    if (!student) return { status: "not_found" };
    if (locationId) {
      const atLocation = student.locations.some(
        (link) => link.locationId === locationId,
      );
      if (!atLocation) return { status: "not_at_location" };
    }
    return {
      status: "found",
      studentId: student.id,
      name: `${student.firstName} ${student.lastName}`,
    };
  }

  if (input.firstName && input.lastName) {
    const matches = await prisma.student.findMany({
      where: {
        status: { in: ["ACTIVE", "TRIAL"] },
        ...(locationId ? { locations: { some: { locationId } } } : {}),
        firstName: { equals: input.firstName.trim(), mode: "insensitive" },
        lastName: { equals: input.lastName.trim(), mode: "insensitive" },
      },
      select: { id: true, firstName: true, lastName: true },
    });
    if (matches.length === 0) return { status: "not_found" };
    if (matches.length > 1) return { status: "ambiguous" };
    const match = matches[0]!;
    return {
      status: "found",
      studentId: match.id,
      name: `${match.firstName} ${match.lastName}`,
    };
  }

  return { status: "not_found" };
}

export type StudentExportRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  dateOfBirth: Date | null;
  status: StudentStatus;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  country: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  guardianName: string | null;
  guardianEmail: string | null;
  guardianPhone: string | null;
  guardianRelationship: string | null;
  notes: string | null;
  locations: { name: string; isPrimary: boolean }[];
  disciplines: string[];
};

export async function exportStudents(options?: {
  filters?: StudentListFilters;
  ids?: string[];
}): Promise<StudentExportRow[]> {
  const conditions: Prisma.StudentWhereInput[] = [];
  if (options?.filters) {
    conditions.push(buildStudentWhere(options.filters, options.filters.now));
  }
  if (options?.ids && options.ids.length > 0) {
    conditions.push({ id: { in: options.ids } });
  }
  const where: Prisma.StudentWhereInput =
    conditions.length > 0 ? { AND: conditions } : {};
  const students = await prisma.student.findMany({
    where,
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    include: {
      locations: { include: { location: true } },
      disciplines: {
        select: { discipline: { select: { name: true } } },
      },
    },
  });

  return students.map((student) => ({
    id: student.id,
    firstName: student.firstName,
    lastName: student.lastName,
    email: student.email,
    phone: student.phone,
    dateOfBirth: student.dateOfBirth,
    status: student.status,
    addressLine: student.addressLine,
    city: student.city,
    state: student.state,
    postcode: student.postcode,
    country: student.country,
    emergencyContactName: student.emergencyContactName,
    emergencyContactPhone: student.emergencyContactPhone,
    guardianName: student.guardianName,
    guardianEmail: student.guardianEmail,
    guardianPhone: student.guardianPhone,
    guardianRelationship: student.guardianRelationship,
    notes: student.notes,
    locations: student.locations.map((link) => ({
      name: link.location.name,
      isPrimary: link.isPrimary,
    })),
    disciplines: student.disciplines
      .map((link) => link.discipline.name)
      .sort((left, right) => left.localeCompare(right)),
  }));
}
