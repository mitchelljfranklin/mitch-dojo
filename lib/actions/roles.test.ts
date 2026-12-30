import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  updateRole: vi.fn(),
  duplicateRole: vi.fn(),
  deleteRole: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  RolePermissionError: class RolePermissionError extends Error {},
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    CREATE_ROLE: "CREATE_ROLE",
    UPDATE_ROLE: "UPDATE_ROLE",
    DUPLICATE_ROLE: "DUPLICATE_ROLE",
    DELETE_ROLE: "DELETE_ROLE",
  },
}));
vi.mock("@/lib/db/roles", () => ({
  RolePermissionError: mocks.RolePermissionError,
  createRole: vi.fn(),
  updateRole: mocks.updateRole,
  duplicateRole: mocks.duplicateRole,
  deleteRole: mocks.deleteRole,
}));

const { updateRoleAction, duplicateRoleAction, deleteRoleAction } =
  await import("./roles");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({
    id: "staff-1",
    permissions: ["roles:manage"],
  });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("role action error redaction", () => {
  it("returns a translated update failure instead of raw error text", async () => {
    mocks.updateRole.mockRejectedValueOnce(new Error("secret SQL detail"));
    const result = await updateRoleAction(
      undefined,
      form({ roleId: "role-1", name: "Custom", description: "" }),
    );
    expect(result).toEqual({ ok: false, message: "updateFailed" });
  });

  it("does not leak raw duplicate/delete errors into redirect URLs", async () => {
    mocks.duplicateRole.mockRejectedValueOnce(new Error("secret SQL detail"));
    await duplicateRoleAction(form({ roleId: "role-1" }));
    let url = decodeURIComponent(String(mocks.redirect.mock.calls.at(-1)?.[0]));
    expect(url).toContain("duplicateFailed");
    expect(url).not.toContain("secret SQL detail");

    mocks.deleteRole.mockRejectedValueOnce(new Error("secret SQL detail"));
    await deleteRoleAction(form({ roleId: "role-1" }));
    url = decodeURIComponent(String(mocks.redirect.mock.calls.at(-1)?.[0]));
    expect(url).toContain("deleteFailed");
    expect(url).not.toContain("secret SQL detail");
  });
});
