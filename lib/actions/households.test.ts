import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  createHousehold: vi.fn(),
  getHouseholdById: vi.fn(),
  updateHousehold: vi.fn(),
  deleteHousehold: vi.fn(),
  syncHouseholdMembers: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
  translate: vi.fn((key: string) => key),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => mocks.translate,
}));
vi.mock("@/lib/db/households", () => ({
  createHousehold: mocks.createHousehold,
  getHouseholdById: mocks.getHouseholdById,
  updateHousehold: mocks.updateHousehold,
  deleteHousehold: mocks.deleteHousehold,
  syncHouseholdMembers: mocks.syncHouseholdMembers,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: { UPDATE_STUDENT: "UPDATE_STUDENT" },
}));

const { updateHouseholdAction } = await import("./households");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    data.append(key, value);
  }
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.updateHousehold.mockResolvedValue(undefined);
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("updateHouseholdAction", () => {
  it("logs the actual notes change with the previous value", async () => {
    mocks.getHouseholdById.mockResolvedValue({
      id: "house-1",
      name: "Smiths",
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      notes: "Old pickup note",
    });
    const result = await updateHouseholdAction(
      undefined,
      form({
        householdId: "house-1",
        name: "Smiths",
        contactName: "",
        contactEmail: "",
        contactPhone: "",
        notes: "New pickup note",
      }),
    );
    expect(result).toEqual({ ok: true, message: "updated" });
    expect(mocks.updateHousehold).toHaveBeenCalledWith("house-1", {
      name: "Smiths",
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      notes: "New pickup note",
    });
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "UPDATE_STUDENT",
      "Household",
      "house-1",
      {
        updated: "Smiths",
        notesChanged: true,
        previousNotes: "Old pickup note",
        hasNotes: true,
      },
    );
  });

  it("logs a cleared note with the previous value and does not flag unchanged notes", async () => {
    mocks.getHouseholdById.mockResolvedValueOnce({
      id: "house-1",
      name: "Smiths",
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      notes: "Old pickup note",
    });
    await updateHouseholdAction(
      undefined,
      form({
        householdId: "house-1",
        name: "Smiths",
        notes: "",
      }),
    );
    expect(mocks.logAudit).toHaveBeenLastCalledWith(
      "staff-1",
      "UPDATE_STUDENT",
      "Household",
      "house-1",
      {
        updated: "Smiths",
        notesChanged: true,
        previousNotes: "Old pickup note",
        hasNotes: false,
      },
    );

    mocks.getHouseholdById.mockResolvedValueOnce({
      id: "house-1",
      name: "Smiths",
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      notes: "Same note",
    });
    await updateHouseholdAction(
      undefined,
      form({
        householdId: "house-1",
        name: "Smiths Renamed",
        notes: "Same note",
      }),
    );
    expect(mocks.logAudit).toHaveBeenLastCalledWith(
      "staff-1",
      "UPDATE_STUDENT",
      "Household",
      "house-1",
      { updated: "Smiths Renamed", notesChanged: false },
    );
  });

  it("returns not-found and skips the write when the household is gone", async () => {
    mocks.getHouseholdById.mockResolvedValue(null);
    const result = await updateHouseholdAction(
      undefined,
      form({ householdId: "missing", name: "Smiths", notes: "" }),
    );
    expect(result).toEqual({ error: "errorNotFound" });
    expect(mocks.updateHousehold).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});

describe("updateHouseholdAction student roster sync", () => {
  it("syncs selected students and records the roster metadata when the form submits the roster", async () => {
    const { syncHouseholdMembers } = await import("@/lib/db/households");
    vi.mocked(syncHouseholdMembers).mockResolvedValue({
      assigned: 1,
      unassigned: 1,
      memberCount: 2,
    });
    mocks.getHouseholdById.mockResolvedValue({
      id: "house-1",
      name: "Smiths",
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      notes: null,
    });
    const data = form({
      householdId: "house-1",
      name: "Smiths",
      studentRosterSubmitted: "1",
    });
    data.append("studentIds", "s1");
    data.append("studentIds", "s2");
    const result = await updateHouseholdAction(undefined, data);
    expect(result).toEqual({ ok: true, message: "updated" });
    expect(syncHouseholdMembers).toHaveBeenCalledWith("house-1", ["s1", "s2"]);
    expect(mocks.logAudit).toHaveBeenLastCalledWith(
      "staff-1",
      "UPDATE_STUDENT",
      "Household",
      "house-1",
      {
        updated: "Smiths",
        notesChanged: false,
        members: { assigned: 1, unassigned: 1, memberCount: 2 },
      },
    );
  });
});
