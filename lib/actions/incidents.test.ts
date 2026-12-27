import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getCurrentUser: vi.fn(),
  getIncidentDetail: vi.fn(),
  setIncidentStatus: vi.fn(),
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
  createIncident: vi.fn(),
  updateIncident: vi.fn(),
  deleteIncident: vi.fn(),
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

const { closeIncidentAction, setIncidentStatusAction } =
  await import("./incidents");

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
  mocks.setIncidentStatus.mockResolvedValue(undefined);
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

  it("does not close a missing or already-closed incident", async () => {
    mocks.getIncidentDetail.mockResolvedValueOnce(null);
    await setIncidentStatusAction(
      form({ incidentId: "inc-1", status: "CLOSED", closingNote: "Done" }),
    );
    mocks.getIncidentDetail.mockResolvedValueOnce(closedIncident);
    await setIncidentStatusAction(
      form({ incidentId: "inc-1", status: "CLOSED", closingNote: "Done" }),
    );
    expect(mocks.setIncidentStatus).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("validates and closes an open incident defensively", async () => {
    mocks.getIncidentDetail.mockResolvedValue(openIncident);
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
      { status: "CLOSED", closingNote: "Done" },
    );
  });

  it("reopens only a closed incident and logs the transition", async () => {
    mocks.getIncidentDetail.mockResolvedValueOnce(openIncident);
    await setIncidentStatusAction(
      form({ incidentId: "inc-1", status: "OPEN" }),
    );
    expect(mocks.setIncidentStatus).not.toHaveBeenCalled();

    mocks.getIncidentDetail.mockResolvedValueOnce(closedIncident);
    await setIncidentStatusAction(
      form({ incidentId: "inc-1", status: "OPEN" }),
    );
    expect(mocks.setIncidentStatus).toHaveBeenCalledWith("inc-1", "OPEN");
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
      { status: "CLOSED", closingNote: "Follow-up done" },
    );
  });
});
