import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  userId: "",
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: mocks.userId,
    permissions: [PERMISSIONS.USERS_MANAGE, PERMISSIONS.SETTINGS_MANAGE],
  }),
  getCurrentUser: async () => ({ id: mocks.userId }),
}));

const {
  changeRoleAction,
  deleteUserAction,
  resetPasswordAction,
  toggleUserAction,
} = await import("@/lib/actions/users");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let actorId = "";
let actorRoleId = "";

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const role = await prisma.role.create({
    data: {
      name: `User Actions Test ${suffix}`,
      permissions: [PERMISSIONS.USERS_MANAGE, PERMISSIONS.SETTINGS_MANAGE],
      isSystem: false,
    },
  });
  actorRoleId = role.id;
  const actor = await prisma.user.create({
    data: {
      email: `users-actions-${suffix}@example.test`,
      name: "User Actions Actor",
      passwordHash: "not-used",
      roleId: role.id,
    },
  });
  actorId = actor.id;
  mocks.userId = actor.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.user
    .deleteMany({ where: { id: actorId } })
    .catch(() => undefined);
  await prisma.role
    .deleteMany({ where: { id: actorRoleId } })
    .catch(() => undefined);
  await prisma.$disconnect();
});

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.append(key, value);
  return data;
}

describe.skipIf(!hasTestDatabase)("user actions return usable state", () => {
  it("refuses disabling your own account instead of silently returning", async () => {
    const result = await toggleUserAction(
      undefined,
      form({ userId: actorId, disabled: "true" }),
    );
    expect(result).toMatchObject({ ok: false });
    expect(result?.message.toLowerCase()).toContain("own account");
    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: actorId },
    });
    expect(stored.disabled).toBe(false);
  });

  it("reports invalid or missing ids for role changes instead of throwing", async () => {
    expect(
      await changeRoleAction(
        undefined,
        form({ userId: "", roleId: "some-role" }),
      ),
    ).toMatchObject({ ok: false });
    expect(
      await changeRoleAction(
        undefined,
        form({ userId: "missing-user", roleId: "some-role" }),
      ),
    ).toEqual({ ok: false, message: "Selected role does not exist." });
    expect(
      await changeRoleAction(
        undefined,
        form({ userId: actorId, roleId: "missing-role" }),
      ),
    ).toEqual({ ok: false, message: "Selected role does not exist." });
    expect(
      await changeRoleAction(
        undefined,
        form({ userId: "missing-user", roleId: actorRoleId }),
      ),
    ).toMatchObject({ ok: false });
  });

  it("reports delete validation failures as state", async () => {
    expect(
      await deleteUserAction(undefined, form({ userId: "" })),
    ).toMatchObject({ ok: false });
    expect(
      await deleteUserAction(undefined, form({ userId: "missing-user" })),
    ).toEqual({ ok: false, message: "That user no longer exists." });
  });

  it("validates password resets and reports missing/SSO accounts", async () => {
    expect(
      await resetPasswordAction(
        undefined,
        form({ userId: actorId, password: "short" }),
      ),
    ).toEqual({
      ok: false,
      message: "Password must be at least 12 characters.",
    });
    expect(
      await resetPasswordAction(
        undefined,
        form({ userId: "missing-user", password: "long-enough-password" }),
      ),
    ).toEqual({ ok: false, message: "That user no longer exists." });
  });
});
