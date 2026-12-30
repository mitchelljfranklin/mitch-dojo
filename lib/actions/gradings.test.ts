import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  listEligibleGradingCandidates: vi.fn(),
  createGradingEvent: vi.fn(),
  setGradingOutcome: vi.fn(),
  markGradingStudentsAbsent: vi.fn(),
  closeGradingEvent: vi.fn(),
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
  closeGradingEvent: mocks.closeGradingEvent,
  createGradingEvent: mocks.createGradingEvent,
  getGradingEvent: async () => ({ discipline: { id: "d1" } }),
  listEligibleGradingCandidates: mocks.listEligibleGradingCandidates,
  markGradingStudentsAbsent: mocks.markGradingStudentsAbsent,
  resendGradingInvite: vi.fn(),
  sendGradingInvites: vi.fn(),
  setGradingOutcome: mocks.setGradingOutcome,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    CREATE_GRADING_EVENT: "CREATE_GRADING_EVENT",
    RECORD_PROMOTION: "RECORD_PROMOTION",
    UPDATE_GRADING_EVENT: "UPDATE_GRADING_EVENT",
  },
}));

const { createGradingEventAction, recordGradingOutcomeAction } =
  await import("./gradings");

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

  it("rejects over-long grading names and notes before looking up candidates", async () => {
    const name = await createGradingEventAction(
      undefined,
      form({
        disciplineId: "d1",
        name: "x".repeat(121),
        date: "2026-12-27",
      }),
    );
    expect(name).toEqual({ error: "errors.nameTooLong" });
    const notes = await createGradingEventAction(
      undefined,
      form({
        disciplineId: "d1",
        name: "Autumn grading",
        date: "2026-12-27",
        notes: "x".repeat(4001),
      }),
    );
    expect(notes).toEqual({ error: "errors.notesTooLong" });
    expect(mocks.listEligibleGradingCandidates).not.toHaveBeenCalled();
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

describe("recordGradingOutcomeAction", () => {
  it("redirects with an error state instead of throwing for known failures", async () => {
    mocks.setGradingOutcome.mockRejectedValueOnce(
      new Error("This grading event is closed."),
    );
    await recordGradingOutcomeAction(
      form({ eventId: "e1", studentId: "s1", outcome: "PROMOTED" }),
    );
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/belts/d1/gradings/e1?outcomeError=closed",
    );
    expect(mocks.logAudit).not.toHaveBeenCalled();

    mocks.redirect.mockClear();
    mocks.setGradingOutcome.mockRejectedValueOnce(
      new Error("A promoted outcome cannot be changed."),
    );
    await recordGradingOutcomeAction(
      form({ eventId: "e1", studentId: "s1", outcome: "ABSENT" }),
    );
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/belts/d1/gradings/e1?outcomeError=promotedLocked",
    );

    mocks.redirect.mockClear();
    mocks.setGradingOutcome.mockRejectedValueOnce(
      new Error("Promotion target must be above the student's current belt."),
    );
    await recordGradingOutcomeAction(
      form({ eventId: "e1", studentId: "s1", outcome: "PROMOTED" }),
    );
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/belts/d1/gradings/e1?outcomeError=notHigher",
    );
  });

  it("records a promotion and audits it on success", async () => {
    mocks.setGradingOutcome.mockResolvedValueOnce(undefined);
    await recordGradingOutcomeAction(
      form({ eventId: "e1", studentId: "s1", outcome: "PROMOTED" }),
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "RECORD_PROMOTION",
      "GradingEvent",
      "e1",
      { studentId: "s1" },
    );
  });
});
