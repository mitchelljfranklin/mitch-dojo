import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  listEligibleGradingCandidates: vi.fn(),
  createGradingEvent: vi.fn(),
  logAudit: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  getCurrentUser: vi.fn(),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next-intl/server", () => ({ getTranslations: mocks.getTranslations }));
vi.mock("@/lib/db/gradings", () => ({
  addStudentToGradingEvent: vi.fn(),
  closeGradingEvent: vi.fn(),
  createGradingEvent: mocks.createGradingEvent,
  listEligibleGradingCandidates: mocks.listEligibleGradingCandidates,
  markGradingStudentsAbsent: vi.fn(),
  resendGradingInvite: vi.fn(),
  sendGradingInvites: vi.fn(),
  setGradingOutcome: vi.fn(),
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: { CREATE_GRADING_EVENT: "CREATE_GRADING_EVENT" },
}));

const { createGradingEventAction } = await import("./gradings");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("createGradingEventAction", () => {
  it("refuses to create an event when no candidates are eligible", async () => {
    mocks.listEligibleGradingCandidates.mockResolvedValue([]);
    const result = await createGradingEventAction(
      undefined,
      form({ disciplineId: "d1", name: "Autumn grading", date: "2026-12-27" }),
    );
    expect(result).toEqual({ error: "errors.noEligible" });
    expect(mocks.createGradingEvent).not.toHaveBeenCalled();
  });

  it("creates the event and redirects with a candidate snapshot", async () => {
    mocks.listEligibleGradingCandidates.mockResolvedValue([
      { studentId: "s1" },
    ]);
    mocks.createGradingEvent.mockResolvedValue({ id: "e1", studentCount: 1 });
    await createGradingEventAction(
      undefined,
      form({
        disciplineId: "d1",
        name: "Autumn grading",
        date: "2026-12-27",
        locationId: "none",
      }),
    );
    expect(mocks.createGradingEvent).toHaveBeenCalledWith(
      expect.objectContaining({ locationId: null }),
    );
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/belts/d1/gradings/e1?created=1",
    );
  });
});
