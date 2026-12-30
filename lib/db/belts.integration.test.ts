import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createStudent, deleteStudent } from "@/lib/db/students";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import { setSessionAttendance } from "@/lib/db/attendance";
import {
  checkPromotionEligibility,
  createBeltRangeEntry,
  deleteBeltRangeEntry,
  deletePromotion,
  getDisciplineProgress,
  getStudentBeltProgress,
  recordPromotion,
  updateBeltRangeEntry,
} from "@/lib/db/belts";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let disciplineId: string;
let studentId: string;
let whiteBeltId: string;
let yellowBeltId: string;

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const discipline = await createDiscipline(`Belt Test ${suffix}`);
  disciplineId = discipline.id;

  studentId = await createStudent({
    firstName: "Grader",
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
    locationIds: [],
    primaryLocationId: "",
    disciplineIds: [discipline.id],
  });

  const white = await createBeltRangeEntry(disciplineId, {
    name: "White",
    colorHex: "#ffffff",
    order: 0,
    requiredTrainings: 0,
  });
  const yellow = await createBeltRangeEntry(disciplineId, {
    name: "Yellow",
    colorHex: "#FFD700",
    order: 1,
    requiredTrainings: 5,
  });
  whiteBeltId = white.id;
  yellowBeltId = yellow.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.studentBelt.deleteMany({ where: { studentId } });
  await prisma.attendance.deleteMany({
    where: { session: { course: { disciplineId } } },
  });
  await prisma.classSession.deleteMany({
    where: { course: { disciplineId } },
  });
  await prisma.beltRangeEntry.deleteMany({ where: { disciplineId } });
  if (studentId) await deleteStudent(studentId).catch(() => undefined);
  await deleteDiscipline(disciplineId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("belt ladder", () => {
  it("creates ordered belt levels for a discipline", async () => {
    const { belts, rows } = await getDisciplineProgress(disciplineId!);
    expect(belts.map((belt) => belt.name)).toEqual(["White", "Yellow"]);
    // The student appears because they are assigned to this discipline.
    const row = rows.find((entry) => entry.studentId === studentId);
    expect(row?.currentBeltName).toBeNull();
    expect(row?.trainingsTotal).toBe(0);

    const progress = await getStudentBeltProgress(studentId!);
    const entry = progress.find((item) => item.disciplineId === disciplineId);
    expect(entry?.currentBeltName).toBeNull();
    expect(entry?.nextBeltName).toBe("White");
    expect(entry?.trainingsTotal).toBe(0);
  });

  it("refuses to delete a belt that has been awarded", async () => {
    await recordPromotion({
      studentId: studentId!,
      beltRangeEntryId: whiteBeltId!,
      awardedAt: new Date("2026-01-15"),
      notes: null,
      awardedById: null,
    });

    const { rows } = await getDisciplineProgress(disciplineId!);
    const row = rows.find((entry) => entry.studentId === studentId);
    expect(row?.currentBeltName).toBe("White");

    await expect(deleteBeltRangeEntry(whiteBeltId!)).rejects.toThrow(
      /awarded/i,
    );
  });

  it("updates a belt definition", async () => {
    const updated = await updateBeltRangeEntry(yellowBeltId!, {
      name: "Yellow Stripe",
      colorHex: "#FFCC00",
      order: 1,
      requiredTrainings: 3,
    });
    expect(updated.name).toBe("Yellow Stripe");
    expect(updated.colorHex).toBe("#FFCC00");
    expect(updated.requiredTrainings).toBe(3);
  });
});

describe.skipIf(!hasTestDatabase)("eligibility", () => {
  it("counts ALL trained sessions across the discipline's courses", async () => {
    // Create a course and a session so attendance can be recorded.
    const course = await prisma.course.create({
      data: {
        name: `Eligibility Course ${suffix}`,
        disciplineId: disciplineId!,
        locationId: (await prisma.location.findFirst())?.id ?? "",
      },
    });

    const session = await prisma.classSession.create({
      data: {
        courseId: course.id,
        locationId: course.locationId,
        date: new Date(Date.UTC(2026, 7, 6)),
        startTime: "17:00",
        endTime: "18:00",
      },
    });

    await setSessionAttendance(
      session.id,
      [{ studentId: studentId!, status: "PRESENT" }],
      null,
    );

    const { rows } = await getDisciplineProgress(disciplineId!);
    const row = rows.find((entry) => entry.studentId === studentId);
    expect(row?.trainingsTotal).toBe(1);
    expect(row?.requiredTrainings).toBe(3);
    expect(row?.isEligible).toBe(false);
  });

  it("eligibility gate reports cumulative counts and thresholds", async () => {
    const eligibility = await checkPromotionEligibility(
      studentId!,
      yellowBeltId!,
    );
    expect(eligibility?.status).toBe("insufficient");
    expect(eligibility?.requiredTrainings).toBe(3);
    expect(eligibility?.currentBeltName).toBe("White");
    expect(eligibility?.targetBeltName).toBe("Yellow Stripe");

    // Award the promotion → now the student is at Yellow, next is beyond.
    await recordPromotion({
      studentId: studentId!,
      beltRangeEntryId: yellowBeltId!,
      awardedAt: new Date(2026, 8, 1),
      notes: null,
      awardedById: null,
    });

    const afterPromotion = await checkPromotionEligibility(
      studentId!,
      yellowBeltId!,
    );
    // After the promotion the student IS at Yellow Stripe — checking
    // eligibility against the same belt reports the current rank. The
    // recorded count (1) sat below the belt's requirement (3), so the
    // promotion reconciled the credit and the counter now covers the rank.
    expect(afterPromotion?.currentBeltName).toBe("Yellow Stripe");
    expect(afterPromotion?.trainingsTotal).toBe(3);
    expect(afterPromotion?.status).toBe("not_higher");

    const lowerTarget = await checkPromotionEligibility(
      studentId!,
      whiteBeltId!,
    );
    expect(lowerTarget?.status).toBe("not_higher");
    await expect(
      recordPromotion({
        studentId: studentId!,
        beltRangeEntryId: whiteBeltId!,
        awardedAt: new Date(2026, 8, 2),
        notes: null,
        awardedById: null,
      }),
    ).rejects.toThrow(/above the student's current belt/i);
    await expect(
      recordPromotion({
        studentId: studentId!,
        beltRangeEntryId: yellowBeltId!,
        awardedAt: new Date(2026, 8, 3),
        notes: null,
        awardedById: null,
      }),
    ).rejects.toThrow(/above the student's current belt/i);
  });
});

describe.skipIf(!hasTestDatabase)("first-belt trainings credit", () => {
  it("credits prior trainings on the first belt and counts them everywhere", async () => {
    // A second student with no belts yet — a transferring green belt.
    const transferId = await createStudent({
      firstName: "Transfer",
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
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [disciplineId!],
    });

    try {
      // First belt with a credit of 10 — the counter continues from there.
      await recordPromotion({
        studentId: transferId,
        beltRangeEntryId: whiteBeltId!,
        awardedAt: new Date("2026-02-01"),
        notes: "Transferred from another dojo",
        awardedById: null,
        trainingsCredit: 10,
      });

      const stored = await prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: {
            studentId: transferId,
            disciplineId: disciplineId!,
          },
        },
        select: { trainingsCredit: true },
      });
      expect(stored?.trainingsCredit).toBe(10);

      // Progress table: credit + the 0 local sessions of this student.
      const { rows } = await getDisciplineProgress(disciplineId!);
      const row = rows.find((entry) => entry.studentId === transferId);
      expect(row?.trainingsTotal).toBe(10);

      // Eligibility gate counts the credit too (10 + 1 local for the first
      // student is separate — this student has no local attendance).
      const eligibility = await checkPromotionEligibility(
        transferId,
        yellowBeltId!,
      );
      expect(eligibility?.trainingsTotal).toBe(10);
      expect(eligibility?.status).toBe("eligible");

      // A later promotion above the count never shrinks the credit: award
      // Yellow Stripe (requires 3) with a count of 10 — no shortfall, so
      // the stored credit stays 10.
      await recordPromotion({
        studentId: transferId,
        beltRangeEntryId: yellowBeltId!,
        awardedAt: new Date(2026, 8, 1),
        notes: null,
        awardedById: null,
      });
      const storedAfterSecond = await prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: {
            studentId: transferId,
            disciplineId: disciplineId!,
          },
        },
        select: { trainingsCredit: true },
      });
      expect(storedAfterSecond?.trainingsCredit).toBe(10);
    } finally {
      await prisma.studentBelt.deleteMany({ where: { studentId: transferId } });
      await deleteStudent(transferId).catch(() => undefined);
    }
  });

  it("ignores a trainings credit supplied on a later promotion", async () => {
    const laterId = await createStudent({
      firstName: "Later",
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
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [disciplineId!],
    });
    try {
      await recordPromotion({
        studentId: laterId,
        beltRangeEntryId: whiteBeltId!,
        awardedAt: new Date("2026-01-10"),
        notes: null,
        awardedById: null,
        trainingsCredit: 4,
      });
      await recordPromotion({
        studentId: laterId,
        beltRangeEntryId: yellowBeltId!,
        awardedAt: new Date("2026-02-10"),
        notes: null,
        awardedById: null,
        trainingsCredit: 50,
      });
      const stored = await prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: {
            studentId: laterId,
            disciplineId: disciplineId!,
          },
        },
        select: { trainingsCredit: true },
      });
      // First-belt credit 4 kept; the later 50 credit is ignored (Yellow
      // requires 3, already covered).
      expect(stored?.trainingsCredit).toBe(4);
    } finally {
      await prisma.studentBelt.deleteMany({ where: { studentId: laterId } });
      await deleteStudent(laterId).catch(() => undefined);
    }
  });

  it("first-belt credit covers the awarded belt's own threshold", async () => {
    // A fresh student promoted straight to Yellow (requires 3 locally, they
    // have 0): the credit entered with the first belt must satisfy the
    // belt's own requirement — this mirrors the action gate counting the
    // just-entered credit, so no override is needed.
    const directId = await createStudent({
      firstName: "Direct",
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
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [disciplineId!],
    });

    try {
      const before = await checkPromotionEligibility(directId, yellowBeltId!);
      expect(before?.status).toBe("insufficient");
      expect(before?.trainingsTotal).toBe(0);

      // The action computes trainings + entered credit for a first belt
      // (currentBeltName null) — with the prefilled credit of 3 the gate
      // passes without an override. Replicate that arithmetic and record.
      const enteredCredit = 3;
      const effective =
        (before?.trainingsTotal ?? 0) +
        (before?.currentBeltName === null ? enteredCredit : 0);
      expect(effective).toBeGreaterThanOrEqual(before?.requiredTrainings ?? 0);

      await recordPromotion({
        studentId: directId,
        beltRangeEntryId: yellowBeltId!,
        awardedAt: new Date("2026-03-01"),
        notes: "Transferred at Yellow",
        awardedById: null,
        trainingsCredit: enteredCredit,
      });

      const stored = await prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: {
            studentId: directId,
            disciplineId: disciplineId!,
          },
        },
        select: { trainingsCredit: true },
      });
      expect(stored?.trainingsCredit).toBe(3);
      const after = await checkPromotionEligibility(directId, yellowBeltId!);
      expect(after?.trainingsTotal).toBe(3);
    } finally {
      await prisma.studentBelt.deleteMany({ where: { studentId: directId } });
      await deleteStudent(directId).catch(() => undefined);
    }
  });

  it("aligns the counter when a promotion jumps ahead of the count", async () => {
    // A student graded two levels in one go: the awarded belt's requirement
    // exceeds their count, so the credit tops up and the NEXT grading's
    // count starts aligned with the new rank.
    const jumpId = await createStudent({
      firstName: "Jumper",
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
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [disciplineId!],
    });

    try {
      const green = await createBeltRangeEntry(disciplineId!, {
        name: "Green",
        colorHex: "#00AA00",
        order: 2,
        requiredTrainings: 10,
      });

      // First belt: White (requires 0) — no credit needed.
      await recordPromotion({
        studentId: jumpId,
        beltRangeEntryId: whiteBeltId!,
        awardedAt: new Date("2026-01-05"),
        notes: null,
        awardedById: null,
      });

      // Double grading straight to Green (requires 10) with 0 local
      // sessions — the counter aligns to the new rank.
      await recordPromotion({
        studentId: jumpId,
        beltRangeEntryId: green.id,
        awardedAt: new Date("2026-06-01"),
        notes: "Double grading",
        awardedById: null,
      });

      const stored = await prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: {
            studentId: jumpId,
            disciplineId: disciplineId!,
          },
        },
        select: { trainingsCredit: true },
      });
      expect(stored?.trainingsCredit).toBe(10);

      const eligibility = await checkPromotionEligibility(jumpId, green.id);
      expect(eligibility?.trainingsTotal).toBe(10);
      expect(eligibility?.currentBeltName).toBe("Green");

      // The skipped rung (order 1) is backfilled so the history shows the
      // complete ladder, marked as a backfill note.
      const history = await prisma.studentBelt.findMany({
        where: { studentId: jumpId },
        select: { beltName: true, notes: true },
      });
      expect(history).toHaveLength(3);
      const backfilled = history.find((row) =>
        row.notes?.includes("Backfilled"),
      );
      expect(backfilled?.beltName).toBe("Yellow Stripe");

      // Current-rank resolution survives the same-date tie: the jump
      // student's progression row must report Green, not a backfill.
      const { rows } = await getDisciplineProgress(disciplineId!);
      const jumpRow = rows.find((entry) => entry.studentId === jumpId);
      expect(jumpRow?.currentBeltName).toBe("Green");
    } finally {
      await prisma.studentBelt.deleteMany({ where: { studentId: jumpId } });
      await deleteStudent(jumpId).catch(() => undefined);
    }
  });

  it("does not duplicate rungs on a normal single-step promotion", async () => {
    const stepId = await createStudent({
      firstName: "Stepper",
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
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [disciplineId!],
    });

    try {
      // First belt at White (entry rank): nothing below to backfill.
      await recordPromotion({
        studentId: stepId,
        beltRangeEntryId: whiteBeltId!,
        awardedAt: new Date("2026-01-05"),
        notes: null,
        awardedById: null,
      });
      // Single step to Yellow Stripe: White is already in history.
      await recordPromotion({
        studentId: stepId,
        beltRangeEntryId: yellowBeltId!,
        awardedAt: new Date("2026-03-05"),
        notes: null,
        awardedById: null,
      });

      const history = await prisma.studentBelt.findMany({
        where: { studentId: stepId },
        select: { beltName: true },
      });
      expect(history.map((row) => row.beltName).sort()).toEqual([
        "White",
        "Yellow Stripe",
      ]);
    } finally {
      await prisma.studentBelt.deleteMany({ where: { studentId: stepId } });
      await deleteStudent(stepId).catch(() => undefined);
    }
  });

  it("floors a first-belt credit at the awarded belt's requirement", async () => {
    // Entering less than the belt's requirement cannot leave the rank
    // unsupported — the save tops the credit up to cover it.
    const floorId = await createStudent({
      firstName: "Floored",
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
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [disciplineId!],
    });

    try {
      await recordPromotion({
        studentId: floorId,
        beltRangeEntryId: yellowBeltId!,
        awardedAt: new Date("2026-02-02"),
        notes: null,
        awardedById: null,
        trainingsCredit: 1,
      });

      const stored = await prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: {
            studentId: floorId,
            disciplineId: disciplineId!,
          },
        },
        select: { trainingsCredit: true },
      });
      expect(stored?.trainingsCredit).toBe(3);
    } finally {
      await prisma.studentBelt.deleteMany({ where: { studentId: floorId } });
      await deleteStudent(floorId).catch(() => undefined);
    }
  });

  it("recomputes the trainings credit when a promotion is deleted", async () => {
    const studentId = await createStudent({
      firstName: "Undo",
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
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [disciplineId!],
    });

    const purple = await createBeltRangeEntry(disciplineId!, {
      name: "Purple",
      colorHex: "#800080",
      order: 3,
      requiredTrainings: 30,
    });

    try {
      await recordPromotion({
        studentId,
        beltRangeEntryId: whiteBeltId!,
        awardedAt: new Date("2026-01-10"),
        notes: null,
        awardedById: null,
      });
      // Jump to Purple (req 30): credit tops up to 30.
      await recordPromotion({
        studentId,
        beltRangeEntryId: purple.id,
        awardedAt: new Date("2026-05-01"),
        notes: "jump",
        awardedById: null,
      });
      const creditAfterJump = await prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: { studentId, disciplineId: disciplineId! },
        },
        select: { trainingsCredit: true },
      });
      expect(creditAfterJump?.trainingsCredit).toBe(30);

      // Deleting the Purple promotion must not leave the synthetic credit:
      // recomputed to cover the highest remaining rank.
      const purplePromotion = await prisma.studentBelt.findFirst({
        where: { studentId, beltName: "Purple" },
      });
      await deletePromotion(purplePromotion!.id);

      const remainingHighest = await prisma.studentBelt.findFirst({
        where: {
          studentId,
          beltRangeEntry: { disciplineId: disciplineId! },
        },
        orderBy: { beltRangeEntry: { order: "desc" } },
        select: { beltRangeEntry: { select: { requiredTrainings: true } } },
      });
      const expectedCredit =
        remainingHighest?.beltRangeEntry?.requiredTrainings ?? 0;

      const creditAfterDelete = await prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: { studentId, disciplineId: disciplineId! },
        },
        select: { trainingsCredit: true },
      });
      expect(creditAfterDelete?.trainingsCredit).toBe(expectedCredit);
      // And it actually dropped from the deleted belt's requirement.
      expect(creditAfterDelete?.trainingsCredit).toBeLessThan(30);
    } finally {
      await prisma.studentBelt.deleteMany({ where: { studentId } });
      await prisma.beltRangeEntry
        .delete({ where: { id: purple.id } })
        .catch(() => undefined);
      await deleteStudent(studentId).catch(() => undefined);
    }
  });
});

describe.skipIf(!hasTestDatabase)("discipline deletion guards", () => {
  it("blocks deleting a discipline with student progression, belt history, or grading history", async () => {
    const guardDiscipline = await createDiscipline(`Guard Karate ${suffix}`);
    const guardStudent = await prisma.student.create({
      data: {
        firstName: "Guard",
        lastName: `Student${suffix}`,
        status: "ACTIVE",
        disciplines: { create: { disciplineId: guardDiscipline.id } },
      },
      select: { id: true },
    });
    let beltEntryId: string | null = null;
    let studentBeltId: string | null = null;
    let gradingEventId: string | null = null;
    try {
      await expect(deleteDiscipline(guardDiscipline.id)).rejects.toThrow(
        /student progression/i,
      );

      await prisma.studentDiscipline.deleteMany({
        where: {
          studentId: guardStudent.id,
          disciplineId: guardDiscipline.id,
        },
      });
      const entry = await createBeltRangeEntry(guardDiscipline.id, {
        name: "White",
        colorHex: "#FFFFFF",
        order: 0,
        requiredTrainings: 0,
      });
      beltEntryId = entry.id;
      const belt = await prisma.studentBelt.create({
        data: {
          studentId: guardStudent.id,
          beltRangeEntryId: entry.id,
          beltName: "White",
          colorHex: "#FFFFFF",
          awardedAt: new Date("2026-01-01"),
        },
        select: { id: true },
      });
      studentBeltId = belt.id;
      await expect(deleteDiscipline(guardDiscipline.id)).rejects.toThrow(
        /belt history/i,
      );

      await prisma.studentBelt.delete({ where: { id: belt.id } });
      studentBeltId = null;
      const event = await prisma.gradingEvent.create({
        data: {
          disciplineId: guardDiscipline.id,
          name: `Guard Grading ${suffix}`,
          date: new Date("2026-06-01"),
        },
        select: { id: true },
      });
      gradingEventId = event.id;
      await expect(deleteDiscipline(guardDiscipline.id)).rejects.toThrow(
        /grading history/i,
      );

      await prisma.gradingEvent.delete({ where: { id: event.id } });
      gradingEventId = null;
      await deleteDiscipline(guardDiscipline.id);
      expect(
        await prisma.discipline.findUnique({
          where: { id: guardDiscipline.id },
        }),
      ).toBeNull();
    } finally {
      if (studentBeltId) {
        await prisma.studentBelt
          .deleteMany({ where: { id: studentBeltId } })
          .catch(() => undefined);
      }
      if (gradingEventId) {
        await prisma.gradingEvent
          .deleteMany({ where: { id: gradingEventId } })
          .catch(() => undefined);
      }
      await prisma.student
        .delete({ where: { id: guardStudent.id } })
        .catch(() => undefined);
      if (beltEntryId) {
        await prisma.beltRangeEntry
          .deleteMany({ where: { id: beltEntryId } })
          .catch(() => undefined);
      }
      await prisma.discipline
        .delete({ where: { id: guardDiscipline.id } })
        .catch(() => undefined);
    }
  });
});

describe.skipIf(!hasTestDatabase)("student belt progress", () => {
  it("reports current and next belt progress per enrolled discipline", async () => {
    const progressDiscipline = await createDiscipline(
      `Progress Karate ${suffix}`,
    );
    const progressWhite = await createBeltRangeEntry(progressDiscipline.id, {
      name: "White",
      colorHex: "#FFFFFF",
      order: 0,
      requiredTrainings: 0,
    });
    await createBeltRangeEntry(progressDiscipline.id, {
      name: "Yellow",
      colorHex: "#FFD700",
      order: 1,
      requiredTrainings: 4,
    });
    const progressStudentId = await createStudent({
      firstName: "Progress",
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
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [progressDiscipline.id],
    });

    try {
      await recordPromotion({
        studentId: progressStudentId,
        beltRangeEntryId: progressWhite.id,
        awardedAt: new Date("2026-01-15"),
        notes: null,
        awardedById: null,
      });

      const rows = await getStudentBeltProgress(progressStudentId);
      const row = rows.find(
        (entry) => entry.disciplineId === progressDiscipline.id,
      );
      expect(row).toBeDefined();
      expect(row?.disciplineName).toBe(`Progress Karate ${suffix}`);
      expect(row?.currentBeltName).toBe("White");
      expect(row?.nextBeltName).toBe("Yellow");
      expect(row?.requiredTrainings).toBe(4);
      expect(row?.trainingsTotal).toBe(0);
      expect(row?.isEligible).toBe(false);

      expect(await getStudentBeltProgress("missing-student")).toEqual([]);
    } finally {
      await prisma.studentBelt.deleteMany({
        where: { studentId: progressStudentId },
      });
      await deleteStudent(progressStudentId).catch(() => undefined);
      await prisma.beltRangeEntry
        .deleteMany({ where: { disciplineId: progressDiscipline.id } })
        .catch(() => undefined);
      await deleteDiscipline(progressDiscipline.id).catch(() => undefined);
    }
  });
});
