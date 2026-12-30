import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getCurrentUser: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  checkPromotionEligibility: vi.fn(),
  recordPromotion: vi.fn(),
  recordHistoricalPromotion: vi.fn(),
  findStudentForImport: vi.fn(),
  deleteDiscipline: vi.fn(),
  deleteBeltRangeEntry: vi.fn(),
  updateBeltRangeEntry: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  tx: {},
  transaction: vi.fn(),
  prisma: {
    discipline: { findUnique: vi.fn() },
    beltRangeEntry: { findUnique: vi.fn(), findMany: vi.fn() },
    studentBelt: { findMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/db/belts", () => ({
  checkPromotionEligibility: mocks.checkPromotionEligibility,
  createBeltRangeEntry: vi.fn(),
  createDiscipline: vi.fn(),
  deleteBeltRangeEntry: mocks.deleteBeltRangeEntry,
  deleteDiscipline: mocks.deleteDiscipline,
  deletePromotion: vi.fn(),
  getDisciplineWithBelts: vi.fn(),
  recordHistoricalPromotion: mocks.recordHistoricalPromotion,
  recordPromotion: mocks.recordPromotion,
  updateBeltRangeEntry: mocks.updateBeltRangeEntry,
}));
vi.mock("@/lib/db/students", () => ({
  findStudentForImport: mocks.findStudentForImport,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    RECORD_PROMOTION: "RECORD_PROMOTION",
    CREATE_DISCIPLINE: "CREATE_DISCIPLINE",
    DELETE_DISCIPLINE: "DELETE_DISCIPLINE",
    CREATE_BELT_LEVEL: "CREATE_BELT_LEVEL",
    UPDATE_BELT_LEVEL: "UPDATE_BELT_LEVEL",
    DELETE_BELT_LEVEL: "DELETE_BELT_LEVEL",
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));

const {
  commitBeltHistoryImportAction,
  deleteBeltLevelAction,
  deleteDisciplineAction,
  recordPromotionAction,
  updateBeltLevelAction,
} = await import("./belts");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.getCurrentUser.mockResolvedValue({ id: "staff-1" });
  mocks.recordPromotion.mockResolvedValue("belt-record-1");
  mocks.logAudit.mockResolvedValue(undefined);
  mocks.prisma.$transaction.mockImplementation(
    async (callback: (tx: unknown) => Promise<unknown>) => callback(mocks.tx),
  );
});

describe("recordPromotionAction override", () => {
  it("requires a written reason when overriding below the requirement", async () => {
    mocks.checkPromotionEligibility.mockResolvedValue({
      status: "insufficient",
      trainingsTotal: 10,
      requiredTrainings: 50,
      currentBeltName: "White",
      targetBeltName: "Yellow",
    });
    const result = await recordPromotionAction(
      undefined,
      form({
        studentId: "s1",
        beltRangeEntryId: "b1",
        awardedAt: "2026-12-27",
        overrideEligibility: "on",
      }),
    );
    expect(result).toEqual({ error: "errors.overrideReasonRequired" });
    expect(mocks.recordPromotion).not.toHaveBeenCalled();
  });

  it("refuses a same or lower target belt even with an override", async () => {
    mocks.checkPromotionEligibility.mockResolvedValue({
      status: "not_higher",
      trainingsTotal: 100,
      requiredTrainings: 0,
      currentBeltName: "Yellow",
      targetBeltName: "White",
    });
    const result = await recordPromotionAction(
      undefined,
      form({
        studentId: "s1",
        beltRangeEntryId: "b1",
        awardedAt: "2026-12-27",
        overrideEligibility: "on",
        overrideReason: "Not allowed",
      }),
    );
    expect(result).toEqual({ error: "errors.notHigherBelt" });
    expect(mocks.recordPromotion).not.toHaveBeenCalled();
  });

  it("maps a concurrent higher-belt race into the same safe error", async () => {
    mocks.checkPromotionEligibility.mockResolvedValue({
      status: "eligible",
      trainingsTotal: 100,
      requiredTrainings: 0,
      currentBeltName: "White",
      targetBeltName: "Yellow",
    });
    mocks.recordPromotion.mockRejectedValueOnce(
      new Error("Promotion target must be above the student's current belt."),
    );
    const result = await recordPromotionAction(
      undefined,
      form({
        studentId: "s1",
        beltRangeEntryId: "b1",
        awardedAt: "2026-12-27",
      }),
    );
    expect(result).toEqual({ error: "errors.notHigherBelt" });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("records the override reason in the audit metadata", async () => {
    mocks.checkPromotionEligibility.mockResolvedValue({
      status: "insufficient",
      trainingsTotal: 10,
      requiredTrainings: 50,
      currentBeltName: "White",
      targetBeltName: "Yellow",
    });
    const result = await recordPromotionAction(
      undefined,
      form({
        studentId: "s1",
        beltRangeEntryId: "b1",
        awardedAt: "2026-12-27",
        overrideEligibility: "on",
        overrideReason: "Exceptional progression",
      }),
    );
    expect(result).toEqual({ ok: true, message: "promotionRecorded" });
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "RECORD_PROMOTION",
      "StudentBelt",
      "belt-record-1",
      {
        studentId: "s1",
        override: true,
        overrideReason: "Exceptional progression",
        recordedTrainings: 10,
        requiredTrainings: 50,
      },
    );
  });

  it("records name snapshots for discipline and belt deletes and belt updates", async () => {
    mocks.prisma.discipline.findUnique.mockResolvedValue({ name: "Karate" });
    mocks.deleteDiscipline.mockResolvedValue(undefined);
    await deleteDisciplineAction(form({ disciplineId: "d1" }));
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "DELETE_DISCIPLINE",
      "Discipline",
      "d1",
      { name: "Karate" },
    );

    mocks.prisma.beltRangeEntry.findUnique.mockResolvedValue({
      name: "Old Yellow",
      disciplineId: "d1",
    });
    mocks.updateBeltRangeEntry.mockResolvedValue(undefined);
    const updated = await updateBeltLevelAction(
      undefined,
      form({
        beltLevelId: "b1",
        name: "Yellow",
        colorHex: "#FFFF00",
        order: "1",
        requiredTrainings: "5",
      }),
    );
    expect(updated).toEqual({ ok: true, message: "beltUpdated" });
    expect(mocks.logAudit).toHaveBeenLastCalledWith(
      "staff-1",
      "UPDATE_BELT_LEVEL",
      "BeltRangeEntry",
      "b1",
      {
        name: "Yellow",
        disciplineId: "d1",
        previousName: "Old Yellow",
      },
    );

    mocks.deleteBeltRangeEntry.mockResolvedValue(undefined);
    await deleteBeltLevelAction(
      form({ beltLevelId: "b1", disciplineId: "d1" }),
    );
    expect(mocks.logAudit).toHaveBeenLastCalledWith(
      "staff-1",
      "DELETE_BELT_LEVEL",
      "BeltRangeEntry",
      "b1",
      { name: "Old Yellow", disciplineId: "d1" },
    );
  });

  it("handles stale belt, discipline and promotion ids", async () => {
    mocks.deleteDiscipline.mockRejectedValueOnce(
      new Error("Discipline not found."),
    );
    await deleteDisciplineAction(form({ disciplineId: "gone" }));
    expect(mocks.logAudit).not.toHaveBeenCalled();

    mocks.updateBeltRangeEntry.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    expect(
      await updateBeltLevelAction(
        undefined,
        form({
          beltLevelId: "gone",
          name: "Yellow",
          colorHex: "#FFFF00",
          order: "1",
          requiredTrainings: "5",
        }),
      ),
    ).toEqual({ error: "errors.beltMissing" });

    mocks.deleteBeltRangeEntry.mockRejectedValueOnce(
      new Error("Belt not found."),
    );
    await expect(
      deleteBeltLevelAction(form({ beltLevelId: "gone", disciplineId: "d1" })),
    ).rejects.toThrow();
    expect(mocks.redirect).toHaveBeenCalledWith(
      expect.stringContaining("beltError=errors.beltMissing"),
    );
  });

  it("runs belt-history import rows in one sorted transaction and audits only success", async () => {
    mocks.prisma.discipline.findUnique.mockResolvedValue({ id: "d1" });
    mocks.prisma.beltRangeEntry.findMany.mockResolvedValue([
      { id: "belt-1", name: "White" },
    ]);
    mocks.prisma.studentBelt.findMany.mockResolvedValue([]);
    mocks.findStudentForImport.mockImplementation(
      async (lookup: { email?: string }) => ({
        status: "found" as const,
        studentId: `student-${lookup.email?.split("@")[0] ?? "x"}`,
      }),
    );
    mocks.recordHistoricalPromotion
      .mockResolvedValueOnce("created")
      .mockRejectedValueOnce(new Error("database failure"));

    const data = new FormData();
    data.set("disciplineId", "d1");
    data.set(
      "file",
      new File(
        [
          "Email,Belt,AwardedAt\n" +
            "b@example.test,White,2026-01-02\n" +
            "a@example.test,White,2026-01-01\n",
        ],
        "belts.csv",
        { type: "text/csv" },
      ),
    );

    const result = await commitBeltHistoryImportAction(undefined, data);

    expect(result).toMatchObject({ ok: false, error: "none" });
    expect(mocks.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mocks.recordHistoricalPromotion).toHaveBeenCalledTimes(2);
    expect(mocks.recordHistoricalPromotion.mock.calls[0]![0]).toMatchObject({
      studentId: "student-a",
    });
    for (const call of mocks.recordHistoricalPromotion.mock.calls) {
      expect(call[1]).toBe(mocks.tx);
    }
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("redirects with translated errors when a discipline has student or grading history", async () => {
    const redirectError = new Error("NEXT_REDIRECT");
    mocks.deleteDiscipline.mockRejectedValueOnce(
      new Error(
        "This discipline has student progression or belt history. Deactivate it instead of deleting.",
      ),
    );
    mocks.redirect.mockImplementationOnce(() => {
      throw redirectError;
    });
    await expect(
      deleteDisciplineAction(form({ disciplineId: "d1" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/belts?disciplineError=errors.disciplineHasProgression",
    );

    mocks.deleteDiscipline.mockRejectedValueOnce(
      new Error(
        "This discipline has grading history. Deactivate it instead of deleting.",
      ),
    );
    mocks.redirect.mockImplementationOnce(() => {
      throw redirectError;
    });
    await expect(
      deleteDisciplineAction(form({ disciplineId: "d1" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/belts?disciplineError=errors.disciplineHasGrading",
    );
  });

  it("passes a trainings credit only when the student has no belt yet", async () => {
    mocks.checkPromotionEligibility.mockResolvedValue({
      status: "eligible",
      trainingsTotal: 10,
      requiredTrainings: 5,
      currentBeltName: "White",
      targetBeltName: "Yellow",
    });
    const result = await recordPromotionAction(
      undefined,
      form({
        studentId: "s1",
        beltRangeEntryId: "b1",
        awardedAt: "2026-12-27",
        trainingsCredit: "7",
      }),
    );
    expect(result).toEqual({ ok: true, message: "promotionRecorded" });
    expect(mocks.recordPromotion).toHaveBeenCalledWith(
      expect.objectContaining({ trainingsCredit: 0 }),
    );

    mocks.recordPromotion.mockClear();
    mocks.checkPromotionEligibility.mockResolvedValue({
      status: "eligible",
      trainingsTotal: 10,
      requiredTrainings: 5,
      currentBeltName: null,
      targetBeltName: "White",
    });
    await recordPromotionAction(
      undefined,
      form({
        studentId: "s1",
        beltRangeEntryId: "white",
        awardedAt: "2026-12-27",
        trainingsCredit: "7",
      }),
    );
    expect(mocks.recordPromotion).toHaveBeenCalledWith(
      expect.objectContaining({ trainingsCredit: 7 }),
    );
  });
});
