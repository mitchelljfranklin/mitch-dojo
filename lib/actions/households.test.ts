import { beforeEach, describe, expect, it, vi } from "vitest";

import { PERMISSIONS } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  requireAnyPermission: vi.fn(),
  createHouseholdWithMembers: vi.fn(),
  getHouseholdById: vi.fn(),
  updateHouseholdWithMembers: vi.fn(),
  deleteHousehold: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
  translate: vi.fn((key: string) => key),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  requireAnyPermission: mocks.requireAnyPermission,
}));
vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => mocks.translate,
}));
vi.mock("@/lib/db/households", () => ({
  createHouseholdWithMembers: mocks.createHouseholdWithMembers,
  getHouseholdById: mocks.getHouseholdById,
  updateHouseholdWithMembers: mocks.updateHouseholdWithMembers,
  deleteHousehold: mocks.deleteHousehold,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: { UPDATE_STUDENT: "UPDATE_STUDENT" },
}));

const { createHouseholdAction, deleteHouseholdAction, updateHouseholdAction } =
  await import("./households");

function form(fields: Record<string, string>, studentIds: string[] = []) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    data.append(key, value);
  }
  for (const id of studentIds) {
    data.append("studentIds", id);
  }
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({
    id: "staff-1",
    permissions: [PERMISSIONS.STUDENTS_EDIT],
  });
  mocks.requireAnyPermission.mockResolvedValue({
    id: "staff-1",
    permissions: [PERMISSIONS.STUDENTS_CREATE],
  });
  mocks.createHouseholdWithMembers.mockResolvedValue({
    id: "house-1",
    memberSummary: null,
  });
  mocks.updateHouseholdWithMembers.mockResolvedValue({
    memberSummary: null,
  });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("createHouseholdAction", () => {
  it("lets a create-only user create a bare household and ignores roster payloads", async () => {
    mocks.requireAnyPermission.mockResolvedValue({
      id: "staff-1",
      permissions: [PERMISSIONS.STUDENTS_CREATE],
    });
    const result = await createHouseholdAction(
      undefined,
      form(
        {
          name: "Smiths",
          studentRosterSubmitted: "1",
        },
        ["s1"],
      ),
    );
    expect(result).toMatchObject({ ok: true, household: { id: "house-1" } });
    expect(mocks.createHouseholdWithMembers).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Smiths" }),
      { studentIds: [], syncRoster: false },
    );
    expect(mocks.logAudit).toHaveBeenCalledTimes(1);
  });

  it("syncs the roster for editors and logs member metadata", async () => {
    mocks.requireAnyPermission.mockResolvedValue({
      id: "staff-1",
      permissions: [PERMISSIONS.STUDENTS_EDIT],
    });
    mocks.createHouseholdWithMembers.mockResolvedValue({
      id: "house-1",
      memberSummary: { assigned: 1, unassigned: 0, memberCount: 1 },
    });
    const result = await createHouseholdAction(
      undefined,
      form({ name: "Smiths", studentRosterSubmitted: "1" }, ["s1"]),
    );
    expect(result).toMatchObject({ ok: true });
    expect(mocks.createHouseholdWithMembers).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Smiths" }),
      { studentIds: ["s1"], syncRoster: true },
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "UPDATE_STUDENT",
      "Household",
      "house-1",
      expect.objectContaining({
        members: { assigned: 1, unassigned: 0, memberCount: 1 },
      }),
    );
  });

  it("maps schema validation failures to inline field errors", async () => {
    const result = await createHouseholdAction(
      undefined,
      form({ name: "", contactEmail: "not-an-email" }),
    );
    expect(result).toEqual({
      error: "errorInvalid",
      fieldErrors: {
        name: "errorName",
        contactEmail: "errorContactEmail",
      },
    });
    expect(mocks.createHouseholdWithMembers).not.toHaveBeenCalled();
  });

  it("returns a student error and skips the audit when the atomic create fails", async () => {
    mocks.requireAnyPermission.mockResolvedValue({
      id: "staff-1",
      permissions: [PERMISSIONS.STUDENTS_EDIT],
    });
    mocks.createHouseholdWithMembers.mockRejectedValue(
      new Error("One or more selected students no longer exist."),
    );
    const result = await createHouseholdAction(
      undefined,
      form({ name: "Smiths", studentRosterSubmitted: "1" }, ["missing"]),
    );
    expect(result).toEqual({
      error: "errorStudents",
      fieldErrors: { studentIds: "errorStudents" },
    });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});

describe("updateHouseholdAction", () => {
  it("maps schema validation failures to inline field errors on update", async () => {
    const result = await updateHouseholdAction(
      undefined,
      form({
        householdId: "house-1",
        name: "",
        contactEmail: "bad",
      }),
    );
    expect(result).toEqual({
      error: "errorInvalid",
      fieldErrors: {
        name: "errorName",
        contactEmail: "errorContactEmail",
      },
    });
    expect(mocks.getHouseholdById).not.toHaveBeenCalled();
  });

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
    expect(mocks.updateHouseholdWithMembers).toHaveBeenCalledWith(
      "house-1",
      {
        name: "Smiths",
        contactName: null,
        contactEmail: null,
        contactPhone: null,
        notes: "New pickup note",
      },
      { studentIds: [], syncRoster: false },
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "UPDATE_STUDENT",
      "Household",
      "house-1",
      {
        updated: "Smiths",
        notesChanged: true,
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
    expect(mocks.updateHouseholdWithMembers).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("syncs selected students atomically and records roster metadata", async () => {
    mocks.updateHouseholdWithMembers.mockResolvedValue({
      memberSummary: { assigned: 1, unassigned: 1, memberCount: 2 },
    });
    mocks.getHouseholdById.mockResolvedValue({
      id: "house-1",
      name: "Smiths",
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      notes: null,
    });
    const result = await updateHouseholdAction(
      undefined,
      form(
        {
          householdId: "house-1",
          name: "Smiths",
          studentRosterSubmitted: "1",
        },
        ["s1", "s2"],
      ),
    );
    expect(result).toEqual({ ok: true, message: "updated" });
    expect(mocks.updateHouseholdWithMembers).toHaveBeenCalledWith(
      "house-1",
      expect.objectContaining({ name: "Smiths" }),
      { studentIds: ["s1", "s2"], syncRoster: true },
    );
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

  it("does not audit a failed roster update", async () => {
    mocks.getHouseholdById.mockResolvedValue({
      id: "house-1",
      name: "Smiths",
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      notes: null,
    });
    mocks.updateHouseholdWithMembers.mockRejectedValue(new Error("invalid"));
    const result = await updateHouseholdAction(
      undefined,
      form(
        {
          householdId: "house-1",
          name: "Smiths",
          studentRosterSubmitted: "1",
        },
        ["missing"],
      ),
    );
    expect(result).toEqual({
      error: "errorStudents",
      fieldErrors: { studentIds: "errorStudents" },
    });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});

describe("deleteHouseholdAction", () => {
  it("logs the household name snapshot so deleted rows stay readable", async () => {
    mocks.getHouseholdById.mockResolvedValue({
      id: "house-1",
      name: "Smiths",
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      notes: null,
    });
    const data = form({ householdId: "house-1" });
    await deleteHouseholdAction(data);
    expect(mocks.deleteHousehold).toHaveBeenCalledWith("house-1");
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "UPDATE_STUDENT",
      "Household",
      "house-1",
      { deleted: true, name: "Smiths" },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/students/households");
  });

  it("does nothing when the household is already gone", async () => {
    mocks.getHouseholdById.mockResolvedValue(null);
    await deleteHouseholdAction(form({ householdId: "missing" }));
    expect(mocks.deleteHousehold).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});

describe("deleteHouseholdAction stale household", () => {
  it("returns without audit when the household disappears before delete", async () => {
    mocks.getHouseholdById.mockResolvedValueOnce({
      id: "house-1",
      name: "Smiths",
      notes: null,
    });
    mocks.deleteHousehold.mockRejectedValueOnce(
      new Error("Record to delete not found."),
    );
    await deleteHouseholdAction(form({ householdId: "house-1" }));
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});
