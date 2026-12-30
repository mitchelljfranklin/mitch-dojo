import {
  type BeltRangeEntry,
  type Discipline,
  type Prisma,
} from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import {
  TRAINED_STATUSES,
  type AttendanceStatusValue,
} from "@/lib/schemas/attendance";
import type { BeltLevelInput } from "@/lib/schemas/belt";
import { PROMOTION_TARGET_NOT_HIGHER_MESSAGE } from "@/lib/belts-errors";

// --------------- disciplines ---------------

export function listDisciplines(): Promise<
  (Discipline & { _count: { beltRangeEntries: number; courses: number } })[]
> {
  return prisma.discipline.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: {
      _count: { select: { beltRangeEntries: true, courses: true } },
    },
  });
}

export function getDiscipline(id: string): Promise<Discipline | null> {
  return prisma.discipline.findUnique({ where: { id } });
}

export function getDisciplineByName(name: string): Promise<Discipline | null> {
  return prisma.discipline.findUnique({ where: { name } });
}

export async function createDiscipline(name: string): Promise<Discipline> {
  return prisma.discipline.create({ data: { name: name.trim() } });
}

export async function deleteDiscipline(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM disciplines WHERE id = ${id} FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new Error("Discipline not found.");
    }
    await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM belt_range_entries WHERE "disciplineId" = ${id} FOR UPDATE
    `;
    const discipline = await tx.discipline.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            courses: true,
            learningRules: true,
            students: true,
            gradingEvents: true,
          },
        },
      },
    });
    if (!discipline) {
      throw new Error("Discipline not found.");
    }
    if (discipline._count.courses > 0) {
      throw new Error(
        "This discipline has courses assigned. Reassign or delete them first.",
      );
    }
    if (discipline._count.learningRules > 0) {
      throw new Error(
        "This discipline is used by learning pages. Remove those rules first.",
      );
    }
    if (discipline._count.students > 0) {
      throw new Error(
        "This discipline has student progression or belt history. Deactivate it instead of deleting.",
      );
    }
    const studentBeltCount = await tx.studentBelt.count({
      where: { beltRangeEntry: { disciplineId: id } },
    });
    if (studentBeltCount > 0) {
      throw new Error(
        "This discipline has student progression or belt history. Deactivate it instead of deleting.",
      );
    }
    if (discipline._count.gradingEvents > 0) {
      throw new Error(
        "This discipline has grading history. Deactivate it instead of deleting.",
      );
    }
    await tx.discipline.delete({ where: { id } });
  });
}

// --------------- discipline belt ladder ---------------

export function getDisciplineWithBelts(disciplineId: string) {
  return prisma.discipline.findUnique({
    where: { id: disciplineId },
    include: { beltRangeEntries: { orderBy: { order: "asc" } } },
  });
}

export async function createBeltRangeEntry(
  disciplineId: string,
  input: BeltLevelInput,
): Promise<BeltRangeEntry> {
  return prisma.beltRangeEntry.create({
    data: { ...input, disciplineId },
  });
}

export async function updateBeltRangeEntry(
  id: string,
  input: BeltLevelInput,
): Promise<BeltRangeEntry> {
  return prisma.beltRangeEntry.update({ where: { id }, data: input });
}

// Belt entries that have been awarded cannot be hard-deleted — that would
// orphan the denormalised history rows.
export async function deleteBeltRangeEntry(id: string): Promise<void> {
  const entry = await prisma.beltRangeEntry.findUnique({
    where: { id },
    include: {
      _count: { select: { studentBelts: true, learningRules: true } },
    },
  });
  if (!entry) {
    throw new Error("Belt not found.");
  }
  if (entry._count.studentBelts > 0) {
    throw new Error(
      "This belt has been awarded to students and cannot be removed.",
    );
  }
  if (entry._count.learningRules > 0) {
    throw new Error(
      "This belt is used by learning pages. Remove those rules first.",
    );
  }
  await prisma.beltRangeEntry.delete({ where: { id } });
}

// --------------- student progression (per discipline, school-wide) ---------------

export type ProgressRow = {
  studentId: string;
  name: string;
  photoKey: string | null;
  currentBeltName: string | null;
  currentBeltColor: string | null;
  awardedAt: Date | null;
  attendanceCount: number;
  trainingsCredit: number;
  trainingsTotal: number;
  nextBeltName: string | null;
  nextBeltColor: string | null;
  requiredTrainings: number | null;
  isEligible: boolean;
};

export type LadderEntry = {
  id: string;
  name: string;
  colorHex: string;
  order: number;
  requiredTrainings: number;
};

export type StudentProgressInput = {
  ladder: LadderEntry[];
  currentBeltEntryId: string | null;
  currentBeltName: string | null;
  currentBeltColor: string | null;
  trainingsCredit: number;
  attendanceCount: number;
};

// Shared progression rule: the next belt is the lowest ladder rung above the
// current one (or the first rung before any award), and a student is eligible
// once their cumulative trainings (prior credit + trained attendance across
// every course of the discipline) reach that rung's requirement.
export function computeStudentProgress(input: StudentProgressInput) {
  const currentBelt = input.currentBeltEntryId
    ? (input.ladder.find((belt) => belt.id === input.currentBeltEntryId) ??
      null)
    : null;
  const sortedLadder = [...input.ladder].sort((a, b) => a.order - b.order);
  const nextBelt = currentBelt
    ? (sortedLadder.find((belt) => belt.order > currentBelt.order) ?? null)
    : (sortedLadder[0] ?? null);
  const requiredTrainings = nextBelt ? nextBelt.requiredTrainings : null;
  const trainingsTotal = input.trainingsCredit + input.attendanceCount;

  return {
    currentBeltName: input.currentBeltName,
    currentBeltColor: input.currentBeltColor,
    trainingsTotal,
    nextBeltName: nextBelt?.name ?? null,
    nextBeltColor: nextBelt?.colorHex ?? null,
    requiredTrainings,
    isEligible:
      requiredTrainings !== null && trainingsTotal >= requiredTrainings,
  };
}

// All ACTIVE/TRIAL students school-wide with their belt progress for this
// discipline: current rank, total trained sessions across ALL courses of
// that discipline (cumulative, from their first class), and whether they
// have met the next belt's required trainings.
export async function getDisciplineProgress(disciplineId: string): Promise<{
  discipline: {
    id: string;
    name: string;
    isActive: boolean;
  } | null;
  belts: BeltRangeEntry[];
  rows: ProgressRow[];
}> {
  const discipline = await prisma.discipline.findUnique({
    where: { id: disciplineId },
    include: { beltRangeEntries: { orderBy: { order: "asc" } } },
  });
  if (!discipline) return { discipline: null, belts: [], rows: [] };

  const belts = discipline.beltRangeEntries;

  const students = await prisma.student.findMany({
    where: {
      status: { in: ["ACTIVE", "TRIAL"] },
      // Only students assigned to this discipline appear in its progression
      // table (StudentDiscipline link, required on the student form).
      disciplines: { some: { disciplineId } },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      photoKey: true,
      // Prior trainings credited when the student's first belt was recorded
      // (transferring students whose history lives outside this system).
      disciplines: {
        where: { disciplineId },
        select: { trainingsCredit: true },
      },
    },
  });

  const history = await prisma.studentBelt.findMany({
    where: {
      studentId: { in: students.map((student) => student.id) },
      beltRangeEntry: { disciplineId },
    },
    // Awarded-at desc decides recency; ladder order breaks ties so a
    // backfilled lower rank (same date) never shadows the newer belt.
    orderBy: [{ awardedAt: "desc" }, { beltRangeEntry: { order: "desc" } }],
    select: {
      id: true,
      studentId: true,
      beltName: true,
      colorHex: true,
      awardedAt: true,
      beltRangeEntryId: true,
    },
  });

  const currentByStudent = new Map<string, (typeof history)[number]>();
  for (const record of history) {
    if (!currentByStudent.has(record.studentId)) {
      currentByStudent.set(record.studentId, record);
    }
  }

  // All course ids belonging to this discipline — attendance across all of
  // them counts towards the student's rank.
  const disciplineCourses = await prisma.course.findMany({
    where: { disciplineId },
    select: { id: true },
  });
  const courseIds = disciplineCourses.map((course) => course.id);

  // One grouped count for the whole roster instead of a query per student.
  const attendanceCounts =
    courseIds.length > 0
      ? await prisma.attendance.groupBy({
          by: ["studentId"],
          where: {
            studentId: { in: students.map((student) => student.id) },
            status: {
              in: TRAINED_STATUSES as unknown as AttendanceStatusValue[],
            },
            session: { courseId: { in: courseIds } },
          },
          _count: { _all: true },
        })
      : [];
  const attendanceByStudent = new Map(
    attendanceCounts.map((row) => [row.studentId, row._count._all]),
  );

  const rows: ProgressRow[] = [];
  for (const student of students) {
    const currentRecord = currentByStudent.get(student.id) ?? null;
    const trainingsCredit = student.disciplines[0]?.trainingsCredit ?? 0;
    const progress = computeStudentProgress({
      ladder: belts,
      currentBeltEntryId: currentRecord?.beltRangeEntryId ?? null,
      currentBeltName: currentRecord?.beltName ?? null,
      currentBeltColor: currentRecord?.colorHex ?? null,
      trainingsCredit,
      attendanceCount: attendanceByStudent.get(student.id) ?? 0,
    });

    rows.push({
      studentId: student.id,
      name: `${student.firstName} ${student.lastName}`,
      photoKey: student.photoKey,
      currentBeltName: progress.currentBeltName,
      currentBeltColor: progress.currentBeltColor,
      awardedAt: currentRecord?.awardedAt ?? null,
      attendanceCount: attendanceByStudent.get(student.id) ?? 0,
      trainingsCredit,
      trainingsTotal: progress.trainingsTotal,
      nextBeltName: progress.nextBeltName,
      nextBeltColor: progress.nextBeltColor,
      requiredTrainings: progress.requiredTrainings,
      isEligible: progress.isEligible,
    });
  }

  return {
    discipline: {
      id: discipline.id,
      name: discipline.name,
      isActive: discipline.isActive,
    },
    belts,
    rows,
  };
}

export type StudentBeltProgress = {
  disciplineId: string;
  disciplineName: string;
  currentBeltName: string | null;
  currentBeltColor: string | null;
  nextBeltName: string | null;
  nextBeltColor: string | null;
  trainingsTotal: number;
  requiredTrainings: number | null;
  isEligible: boolean;
};

// Per-discipline progression for one student, using the same rules as the
// roster progression table: cumulative trained attendance across every course
// of the discipline plus any transfer trainings credit.
export async function getStudentBeltProgress(
  studentId: string,
): Promise<StudentBeltProgress[]> {
  const links = await prisma.studentDiscipline.findMany({
    where: { studentId },
    orderBy: { discipline: { name: "asc" } },
    select: {
      disciplineId: true,
      trainingsCredit: true,
      discipline: {
        select: {
          name: true,
          beltRangeEntries: { orderBy: { order: "asc" } },
          courses: { select: { id: true } },
        },
      },
    },
  });

  const history = await prisma.studentBelt.findMany({
    where: { studentId },
    orderBy: [{ awardedAt: "desc" }, { beltRangeEntry: { order: "desc" } }],
    select: {
      beltName: true,
      colorHex: true,
      beltRangeEntryId: true,
      beltRangeEntry: { select: { disciplineId: true } },
    },
  });
  if (links.length === 0 && history.length === 0) return [];

  const latestByDiscipline = new Map<string, (typeof history)[number]>();
  for (const record of history) {
    const disciplineId = record.beltRangeEntry?.disciplineId;
    if (!disciplineId || latestByDiscipline.has(disciplineId)) continue;
    latestByDiscipline.set(disciplineId, record);
  }

  // Imported/legacy promotion records can exist without a StudentDiscipline
  // link. Include those disciplines as read-only progress rows so history
  // never disappears from the record just because the link is missing.
  const linkedDisciplineIds = new Set(links.map((link) => link.disciplineId));
  const missingDisciplineIds = [...latestByDiscipline.keys()].filter(
    (disciplineId) => !linkedDisciplineIds.has(disciplineId),
  );
  const fallbackDisciplines =
    missingDisciplineIds.length > 0
      ? await prisma.discipline.findMany({
          where: { id: { in: missingDisciplineIds } },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            beltRangeEntries: { orderBy: { order: "asc" } },
            courses: { select: { id: true } },
          },
        })
      : [];
  const allLinks = [
    ...links,
    ...fallbackDisciplines.map((discipline) => ({
      disciplineId: discipline.id,
      trainingsCredit: 0,
      discipline,
    })),
  ].sort((first, second) =>
    first.discipline.name.localeCompare(second.discipline.name),
  );

  const courseIds = allLinks.flatMap((link) =>
    link.discipline.courses.map((course) => course.id),
  );
  const attendanceByDiscipline = new Map<string, number>();
  if (courseIds.length > 0) {
    const attendance = await prisma.attendance.findMany({
      where: {
        studentId,
        status: {
          in: TRAINED_STATUSES as unknown as AttendanceStatusValue[],
        },
        session: { courseId: { in: courseIds } },
      },
      select: {
        session: { select: { course: { select: { disciplineId: true } } } },
      },
    });
    for (const row of attendance) {
      const disciplineId = row.session.course.disciplineId;
      attendanceByDiscipline.set(
        disciplineId,
        (attendanceByDiscipline.get(disciplineId) ?? 0) + 1,
      );
    }
  }

  const progress: StudentBeltProgress[] = [];
  for (const link of allLinks) {
    const belts = link.discipline.beltRangeEntries;
    const currentRecord = latestByDiscipline.get(link.disciplineId) ?? null;
    const currentBelt = currentRecord
      ? (belts.find((belt) => belt.id === currentRecord.beltRangeEntryId) ??
        null)
      : null;
    const nextBelt = currentBelt
      ? (belts
          .filter((belt) => belt.order > currentBelt.order)
          .sort((a, b) => a.order - b.order)[0] ?? null)
      : (belts[0] ?? null);
    if (!currentRecord && !nextBelt) continue;

    const trainingsTotal =
      link.trainingsCredit +
      (attendanceByDiscipline.get(link.disciplineId) ?? 0);
    const requiredTrainings = nextBelt ? nextBelt.requiredTrainings : null;

    progress.push({
      disciplineId: link.disciplineId,
      disciplineName: link.discipline.name,
      currentBeltName: currentRecord?.beltName ?? null,
      currentBeltColor: currentRecord?.colorHex ?? null,
      nextBeltName: nextBelt?.name ?? null,
      nextBeltColor: nextBelt?.colorHex ?? null,
      trainingsTotal,
      requiredTrainings,
      isEligible:
        requiredTrainings !== null && trainingsTotal >= requiredTrainings,
    });
  }
  return progress;
}

// --------------- promotion history ---------------

export async function getStudentBeltHistory(studentId: string) {
  return prisma.studentBelt.findMany({
    where: { studentId },
    orderBy: [{ awardedAt: "desc" }, { beltRangeEntry: { order: "desc" } }],
    include: {
      beltRangeEntry: {
        include: { discipline: { select: { id: true, name: true } } },
      },
    },
  });
}

async function lockDisciplineForPromotion(
  tx: Prisma.TransactionClient,
  disciplineId: string,
): Promise<void> {
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM disciplines WHERE id = ${disciplineId} FOR KEY SHARE
  `;
  if (locked.length === 0) {
    throw new Error("Discipline not found.");
  }
}

type RecordPromotionInput = {
  studentId: string;
  beltRangeEntryId: string;
  awardedAt: Date;
  notes: string | null;
  awardedById: string | null;
  // Prior trainings asserted with the FIRST belt (transferring students
  // whose history lives outside the system). Ignored once the student
  // already has any belt in the discipline — the one-time credit belongs to
  // the first promotion only. The counter is still reconciled on EVERY
  // promotion so it always covers the awarded belt's requirement — a
  // multi-level grading or an override promotion aligns the next grading's
  // count with the new rank.
  trainingsCredit?: number;
};

async function recordPromotionInTransaction(
  tx: Prisma.TransactionClient,
  input: RecordPromotionInput,
): Promise<string> {
  // Serialise promotions for the same student so concurrent retries cannot
  // create duplicate StudentBelt rows or duplicate backfills.
  await tx.$queryRaw`SELECT "id" FROM "students" WHERE "id" = ${input.studentId} FOR UPDATE`;

  const beltEntry = await tx.beltRangeEntry.findUnique({
    where: { id: input.beltRangeEntryId },
    select: {
      name: true,
      colorHex: true,
      disciplineId: true,
      requiredTrainings: true,
      order: true,
    },
  });
  if (!beltEntry) {
    throw new Error("Belt not found.");
  }
  await lockDisciplineForPromotion(tx, beltEntry.disciplineId);
  const currentHighest = await tx.studentBelt.findFirst({
    where: {
      studentId: input.studentId,
      beltRangeEntry: { disciplineId: beltEntry.disciplineId },
    },
    orderBy: { beltRangeEntry: { order: "desc" } },
    select: { beltRangeEntry: { select: { order: true } } },
  });
  if (
    currentHighest?.beltRangeEntry &&
    beltEntry.order <= currentHighest.beltRangeEntry.order
  ) {
    throw new Error(PROMOTION_TARGET_NOT_HIGHER_MESSAGE);
  }

  // Missing rungs below the awarded belt (first belt at a higher rank, or
  // a multi-level grading) are backfilled so the student's history shows
  // a complete ladder view.
  const [disciplineBelts, existingHistory] = await Promise.all([
    tx.beltRangeEntry.findMany({
      where: { disciplineId: beltEntry.disciplineId },
      orderBy: { order: "asc" },
      select: { id: true, name: true, colorHex: true, order: true },
    }),
    tx.studentBelt.findMany({
      where: {
        studentId: input.studentId,
        beltRangeEntry: { disciplineId: beltEntry.disciplineId },
      },
      select: { id: true, beltRangeEntryId: true },
    }),
  ]);
  const recordedEntryIds = new Set(
    existingHistory.map((row) => row.beltRangeEntryId),
  );
  const skippedBelts = disciplineBelts.filter(
    (belt) => belt.order < beltEntry.order && !recordedEntryIds.has(belt.id),
  );
  if (skippedBelts.length > 0) {
    await tx.studentBelt.createMany({
      data: skippedBelts.map((belt) => ({
        studentId: input.studentId,
        beltRangeEntryId: belt.id,
        beltName: belt.name,
        colorHex: belt.colorHex,
        awardedAt: input.awardedAt,
        notes: `Backfilled — rank recorded directly at ${beltEntry.name}`,
      })),
    });
  }

  const createdPromotion = await tx.studentBelt.create({
    data: {
      studentId: input.studentId,
      beltRangeEntryId: input.beltRangeEntryId,
      beltName: beltEntry.name,
      colorHex: beltEntry.colorHex,
      awardedAt: input.awardedAt,
      notes: input.notes,
      awardedById: input.awardedById,
    },
    select: { id: true },
  });

  const enteredCredit =
    existingHistory.length === 0 ? (input.trainingsCredit ?? 0) : 0;
  const [link, disciplineCourses] = await Promise.all([
    tx.studentDiscipline.findUnique({
      where: {
        studentId_disciplineId: {
          studentId: input.studentId,
          disciplineId: beltEntry.disciplineId,
        },
      },
      select: { trainingsCredit: true },
    }),
    tx.course.findMany({
      where: { disciplineId: beltEntry.disciplineId },
      select: { id: true },
    }),
  ]);
  const existingCredit = link?.trainingsCredit ?? 0;
  const attendance =
    disciplineCourses.length > 0
      ? await tx.attendance.count({
          where: {
            studentId: input.studentId,
            status: {
              in: TRAINED_STATUSES as unknown as AttendanceStatusValue[],
            },
            session: {
              courseId: { in: disciplineCourses.map((course) => course.id) },
            },
          },
        })
      : 0;

  // Reconcile: the counter (credit + attendance) must never sit below
  // the belt just awarded — top the credit up by any shortfall. An
  // eligible promotion never needs a top-up (shortfall 0), and extra
  // entered credit is kept as-is.
  const provisionalCount = existingCredit + enteredCredit + attendance;
  const shortfall = Math.max(0, beltEntry.requiredTrainings - provisionalCount);
  const finalCredit = existingCredit + enteredCredit + shortfall;

  if (finalCredit > 0 && (shortfall > 0 || enteredCredit > 0)) {
    await tx.studentDiscipline.upsert({
      where: {
        studentId_disciplineId: {
          studentId: input.studentId,
          disciplineId: beltEntry.disciplineId,
        },
      },
      create: {
        studentId: input.studentId,
        disciplineId: beltEntry.disciplineId,
        trainingsCredit: finalCredit,
      },
      update: { trainingsCredit: finalCredit },
    });
  }

  return createdPromotion.id;
}

export async function recordPromotion(
  input: RecordPromotionInput,
  tx?: Prisma.TransactionClient,
): Promise<string> {
  if (tx) {
    return recordPromotionInTransaction(tx, input);
  }
  return prisma.$transaction((transaction) =>
    recordPromotionInTransaction(transaction, input),
  );
}

export async function deletePromotion(promotionId: string): Promise<void> {
  const promotion = await prisma.studentBelt.findUnique({
    where: { id: promotionId },
    select: {
      studentId: true,
      beltRangeEntry: { select: { disciplineId: true } },
    },
  });
  if (!promotion) return;
  const disciplineId = promotion.beltRangeEntry?.disciplineId ?? null;

  await prisma.$transaction(async (tx) => {
    await tx.studentBelt.delete({ where: { id: promotionId } });
    if (!disciplineId) return;

    // Recompute the carry-in credit so it still covers the highest remaining
    // rank (0 when none remain). Deleting an override promotion must not
    // leave the synthetic credit behind, which would overstate eligibility.
    const remaining = await tx.studentBelt.findFirst({
      where: {
        studentId: promotion.studentId,
        beltRangeEntry: { disciplineId },
      },
      orderBy: { beltRangeEntry: { order: "desc" } },
      select: { beltRangeEntry: { select: { requiredTrainings: true } } },
    });

    if (!remaining?.beltRangeEntry) {
      await tx.studentDiscipline.updateMany({
        where: { studentId: promotion.studentId, disciplineId },
        data: { trainingsCredit: 0 },
      });
      return;
    }

    const courseIds = (
      await tx.course.findMany({
        where: { disciplineId },
        select: { id: true },
      })
    ).map((course) => course.id);
    const attendance =
      courseIds.length > 0
        ? await tx.attendance.count({
            where: {
              studentId: promotion.studentId,
              status: {
                in: TRAINED_STATUSES as unknown as AttendanceStatusValue[],
              },
              session: { courseId: { in: courseIds } },
            },
          })
        : 0;

    const credit = Math.max(
      0,
      remaining.beltRangeEntry.requiredTrainings - attendance,
    );
    await tx.studentDiscipline.updateMany({
      where: { studentId: promotion.studentId, disciplineId },
      data: { trainingsCredit: credit },
    });
  });
}

// --------------- eligibility gate ---------------

export type PromotionEligibility = {
  status: "eligible" | "insufficient" | "not_higher";
  trainingsTotal: number;
  requiredTrainings: number | null;
  currentBeltName: string | null;
  targetBeltName: string;
};

// Server-side eligibility gate for a promotion: counts ALL Present/Late
// attendance across ALL courses of the target belt's discipline (cumulative
// — every trained session from the student's first class counts towards
// their ranks), plus any prior-trainings credit recorded with their first
// belt. Reused by the record-promotion action and integration tests.
export async function checkPromotionEligibility(
  studentId: string,
  beltRangeEntryId: string,
): Promise<NonNullable<PromotionEligibility> | null> {
  const target = await prisma.beltRangeEntry.findUnique({
    where: { id: beltRangeEntryId },
    select: {
      name: true,
      order: true,
      requiredTrainings: true,
      disciplineId: true,
    },
  });
  if (!target) return null;

  const [currentRecord, disciplineLink, disciplineCourseIds] =
    await Promise.all([
      prisma.studentBelt.findFirst({
        where: {
          studentId,
          beltRangeEntry: { disciplineId: target.disciplineId },
        },
        // Current rank is the highest ladder rung in history (historical
        // imports can carry out-of-order dates), matching recordPromotion.
        orderBy: [{ beltRangeEntry: { order: "desc" } }, { awardedAt: "desc" }],
        select: {
          beltName: true,
          beltRangeEntry: { select: { order: true } },
        },
      }),
      prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: {
            studentId,
            disciplineId: target.disciplineId,
          },
        },
        select: { trainingsCredit: true },
      }),
      prisma.course.findMany({
        where: { disciplineId: target.disciplineId },
        select: { id: true },
      }),
    ]);

  const trainingsTotal =
    (disciplineLink?.trainingsCredit ?? 0) +
    (disciplineCourseIds.length > 0
      ? await prisma.attendance.count({
          where: {
            studentId,
            status: {
              in: TRAINED_STATUSES as unknown as AttendanceStatusValue[],
            },
            session: {
              courseId: { in: disciplineCourseIds.map((course) => course.id) },
            },
          },
        })
      : 0);

  const currentOrder = currentRecord?.beltRangeEntry?.order ?? null;
  const notHigher = currentOrder !== null && target.order <= currentOrder;
  return {
    status: notHigher
      ? "not_higher"
      : trainingsTotal >= target.requiredTrainings
        ? "eligible"
        : "insufficient",
    trainingsTotal,
    requiredTrainings: target.requiredTrainings,
    currentBeltName: currentRecord?.beltName ?? null,
    targetBeltName: target.name,
  };
}

// --------------- historical promotion import ---------------

export async function recordHistoricalPromotion(
  input: {
    studentId: string;
    beltRangeEntryId: string;
    awardedAt: Date;
    notes: string | null;
  },
  tx?: Prisma.TransactionClient,
): Promise<"created" | "skipped"> {
  const run = async (db: Prisma.TransactionClient) => {
    const beltEntry = await db.beltRangeEntry.findUnique({
      where: { id: input.beltRangeEntryId },
      select: { name: true, colorHex: true, disciplineId: true },
    });
    if (!beltEntry) {
      throw new Error("Belt not found.");
    }
    await lockDisciplineForPromotion(db, beltEntry.disciplineId);

    const dayStart = new Date(
      Date.UTC(
        input.awardedAt.getUTCFullYear(),
        input.awardedAt.getUTCMonth(),
        input.awardedAt.getUTCDate(),
      ),
    );
    const dayEnd = new Date(dayStart.getTime());
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);
    const duplicate = await db.studentBelt.findFirst({
      where: {
        studentId: input.studentId,
        beltRangeEntryId: input.beltRangeEntryId,
        awardedAt: { gte: dayStart, lt: dayEnd },
      },
      select: { id: true },
    });
    if (duplicate) return "skipped" as const;

    await db.studentBelt.create({
      data: {
        studentId: input.studentId,
        beltRangeEntryId: input.beltRangeEntryId,
        beltName: beltEntry.name,
        colorHex: beltEntry.colorHex,
        awardedAt: input.awardedAt,
        notes: input.notes,
      },
    });
    // A historical award still links the student to the belt's discipline so
    // progression/history surfaces include imported records.
    await db.studentDiscipline.upsert({
      where: {
        studentId_disciplineId: {
          studentId: input.studentId,
          disciplineId: beltEntry.disciplineId,
        },
      },
      update: {},
      create: {
        studentId: input.studentId,
        disciplineId: beltEntry.disciplineId,
        trainingsCredit: 0,
      },
    });
    return "created" as const;
  };

  if (tx) return run(tx);
  return prisma.$transaction(run);
}

export type BeltHistoryRow = Awaited<
  ReturnType<typeof getStudentBeltHistory>
>[number];

export type DisciplineWhere = Prisma.DisciplineWhereInput;
