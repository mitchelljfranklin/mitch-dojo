import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getCurrentUser: vi.fn(),
  getIncidentDetail: vi.fn(),
  setIncidentStatus: vi.fn(),
  createIncident: vi.fn(),
  updateIncident: vi.fn(),
  deleteIncident: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
  translate: vi.fn((key: string) => key),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));
vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => mocks.translate,
}));
vi.mock("@/lib/db/incidents", () => ({
  getIncidentDetail: mocks.getIncidentDetail,
  setIncidentStatus: mocks.setIncidentStatus,
  createIncident: mocks.createIncident,
  updateIncident: mocks.updateIncident,
  deleteIncident: mocks.deleteIncident,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    CREATE_INCIDENT: "CREATE_INCIDENT",
    UPDATE_INCIDENT: "UPDATE_INCIDENT",
    CLOSE_INCIDENT: "CLOSE_INCIDENT",
    REOPEN_INCIDENT: "REOPEN_INCIDENT",
    DELETE_INCIDENT: "DELETE_INCIDENT",
  },
}));

const {
  closeIncidentAction,
  createIncidentAction,
  deleteIncidentAction,
  setIncidentStatusAction,
  updateIncidentAction,
} = await import("./incidents");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    data.append(key, value);
  }
  return data;
}

const openIncident = { id: "inc-1", status: "OPEN" };
const closedIncident = { id: "inc-1", status: "CLOSED" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.getCurrentUser.mockResolvedValue({ id: "staff-1" });
  mocks.logAudit.mockResolvedValue(undefined);
  mocks.setIncidentStatus.mockResolvedValue(true);
});

describe("createIncidentAction", () => {
  it("logs incident creation without sensitive title metadata", async () => {
    mocks.createIncident.mockResolvedValue({ id: "inc-new" });
    mocks.getCurrentUser.mockResolvedValue({ id: "staff-1" });

    const result = await createIncidentAction(
      undefined,
      form({
        title: "Private injury title",
        occurredAt: "2026-12-01",
        severity: "MINOR",
        description: "Private description",
      }),
    );

    expect(result).toEqual({ ok: true, message: "new.logged" });
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "CREATE_INCIDENT",
      "Incident",
      "inc-new",
    );
  });
});

describe("setIncidentStatusAction", () => {
  it("rejects a crafted close without a valid closing note", async () => {
    mocks.getIncidentDetail.mockResolvedValue(openIncident);
    await setIncidentStatusAction(
      form({ incidentId: "inc-1", status: "CLOSED", closingNote: "   " }),
    );
    expect(mocks.setIncidentStatus).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();

    await setIncidentStatusAction(
      form({
        incidentId: "inc-1",
        status: "CLOSED",
        closingNote: "x".repeat(2001),
      }),
    );
    expect(mocks.setIncidentStatus).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("does not log when the conditional close does not apply", async () => {
    mocks.setIncidentStatus.mockResolvedValueOnce(false);
    await setIncidentStatusAction(
      form({ incidentId: "inc-1", status: "CLOSED", closingNote: "Done" }),
    );
    expect(mocks.setIncidentStatus).toHaveBeenCalledWith(
      "inc-1",
      "CLOSED",
      "Done",
    );
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("validates and closes an open incident defensively", async () => {
    await setIncidentStatusAction(
      form({ incidentId: "inc-1", status: "CLOSED", closingNote: "Done" }),
    );
    expect(mocks.setIncidentStatus).toHaveBeenCalledWith(
      "inc-1",
      "CLOSED",
      "Done",
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "CLOSE_INCIDENT",
      "Incident",
      "inc-1",
      { status: "CLOSED", hasClosingNote: true },
    );
  });

  it("reopens only when the conditional reopen applies and logs the transition", async () => {
    mocks.setIncidentStatus.mockResolvedValueOnce(false);
    await setIncidentStatusAction(
      form({ incidentId: "inc-1", status: "OPEN" }),
    );
    expect(mocks.setIncidentStatus).toHaveBeenCalledWith("inc-1", "OPEN");
    expect(mocks.logAudit).not.toHaveBeenCalled();

    mocks.setIncidentStatus.mockResolvedValueOnce(true);
    await setIncidentStatusAction(
      form({ incidentId: "inc-1", status: "OPEN" }),
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "REOPEN_INCIDENT",
      "Incident",
      "inc-1",
      { status: "OPEN", previousStatus: "CLOSED" },
    );
  });
});

describe("closeIncidentAction", () => {
  it("rejects missing incidents and already-closed reports", async () => {
    mocks.getIncidentDetail.mockResolvedValueOnce(null);
    let result = await closeIncidentAction(
      undefined,
      form({ incidentId: "inc-1", closingNote: "Done" }),
    );
    expect(result).toEqual({ ok: false, message: "notFound" });

    mocks.getIncidentDetail.mockResolvedValueOnce(closedIncident);
    result = await closeIncidentAction(
      undefined,
      form({ incidentId: "inc-1", closingNote: "Done" }),
    );
    expect(result).toEqual({ ok: false, message: "alreadyClosed" });
    expect(mocks.setIncidentStatus).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("requires a valid note and closes once with an audit entry", async () => {
    mocks.getIncidentDetail.mockResolvedValue(openIncident);
    const invalid = await closeIncidentAction(
      undefined,
      form({ incidentId: "inc-1", closingNote: "x".repeat(2001) }),
    );
    expect(invalid).toEqual({ ok: false, message: "noteRequired" });
    expect(mocks.setIncidentStatus).not.toHaveBeenCalled();

    const result = await closeIncidentAction(
      undefined,
      form({ incidentId: "inc-1", closingNote: "  Follow-up done  " }),
    );
    expect(result).toEqual({ ok: true, message: "closed" });
    expect(mocks.setIncidentStatus).toHaveBeenCalledWith(
      "inc-1",
      "CLOSED",
      "Follow-up done",
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "CLOSE_INCIDENT",
      "Incident",
      "inc-1",
      { status: "CLOSED", hasClosingNote: true },
    );
  });

  it("does not duplicate the audit entry when a concurrent close wins", async () => {
    mocks.getIncidentDetail.mockResolvedValue(openIncident);
    mocks.setIncidentStatus.mockResolvedValueOnce(false);
    const result = await closeIncidentAction(
      undefined,
      form({ incidentId: "inc-1", closingNote: "Second note" }),
    );
    expect(result).toEqual({ ok: false, message: "alreadyClosed" });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("returns alreadyClosed on a repeat close after the first succeeds", async () => {
    mocks.getIncidentDetail.mockResolvedValueOnce(openIncident);
    const first = await closeIncidentAction(
      undefined,
      form({ incidentId: "inc-1", closingNote: "Done" }),
    );
    expect(first).toEqual({ ok: true, message: "closed" });
    expect(mocks.logAudit).toHaveBeenCalledTimes(1);

    mocks.getIncidentDetail.mockResolvedValueOnce(closedIncident);
    const repeat = await closeIncidentAction(
      undefined,
      form({ incidentId: "inc-1", closingNote: "Overwrite" }),
    );
    expect(repeat).toEqual({ ok: false, message: "alreadyClosed" });
    expect(mocks.setIncidentStatus).toHaveBeenCalledTimes(1);
    expect(mocks.logAudit).toHaveBeenCalledTimes(1);
  });
});

describe("incident stale foreign or missing ids", () => {
  it("returns a safe error on stale student/location foreign keys and missing incidents", async () => {
    mocks.createIncident.mockRejectedValueOnce(
      new Error("Foreign key constraint failed on the field: studentId"),
    );
    expect(
      await createIncidentAction(
        undefined,
        form({
          title: "Ankle sprain",
          occurredAt: "2026-12-01",
          description: "Landed awkwardly",
        }),
      ),
    ).toEqual({ error: "form.invalid" });

    mocks.updateIncident.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    expect(
      await updateIncidentAction(
        undefined,
        form({
          incidentId: "gone",
          title: "Ankle sprain",
          occurredAt: "2026-12-01",
          description: "Landed awkwardly",
        }),
      ),
    ).toEqual({ error: "form.invalid" });

    mocks.deleteIncident.mockRejectedValueOnce(
      new Error("Record to delete not found."),
    );
    await deleteIncidentAction(form({ incidentId: "gone" }));
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});
