import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getCurrentUser: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  checkPromotionEligibility: vi.fn(),
  recordPromotion: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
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
  deleteBeltRangeEntry: vi.fn(),
  deleteDiscipline: vi.fn(),
  deletePromotion: vi.fn(),
  getDisciplineWithBelts: vi.fn(),
  recordHistoricalPromotion: vi.fn(),
  recordPromotion: mocks.recordPromotion,
  updateBeltRangeEntry: vi.fn(),
}));
vi.mock("@/lib/db/students", () => ({ findStudentForImport: vi.fn() }));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: { RECORD_PROMOTION: "RECORD_PROMOTION" },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const { recordPromotionAction } = await import("./belts");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.getCurrentUser.mockResolvedValue({ id: "staff-1" });
  mocks.recordPromotion.mockResolvedValue(undefined);
  mocks.logAudit.mockResolvedValue(undefined);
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
      "b1",
      {
        studentId: "s1",
        override: true,
        overrideReason: "Exceptional progression",
        recordedTrainings: 10,
        requiredTrainings: 50,
      },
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
