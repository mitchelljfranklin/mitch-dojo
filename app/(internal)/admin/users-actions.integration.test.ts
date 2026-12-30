import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import bcrypt from "bcryptjs";

import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  userId: "",
  permissions: [] as string[],
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: mocks.userId,
    permissions: mocks.permissions,
  }),
  getCurrentUser: async () => ({ id: mocks.userId }),
}));

const {
  addUserAction,
  changeRoleAction,
  deleteUserAction,
  resetPasswordAction,
  toggleUserAction,
} = await import("@/lib/actions/users");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let actorId = "";
let targetUserId = "";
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
  const target = await prisma.user.create({
    data: {
      email: `users-actions-target-${suffix}@example.test`,
      name: "User Actions Target",
      passwordHash: "target-local-hash",
      roleId: role.id,
    },
  });
  targetUserId = target.id;
  mocks.userId = actor.id;
  mocks.permissions = [PERMISSIONS.USERS_MANAGE, PERMISSIONS.SETTINGS_MANAGE];
});

afterEach(() => {
  mocks.permissions = [PERMISSIONS.USERS_MANAGE, PERMISSIONS.SETTINGS_MANAGE];
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.auditLog
    .deleteMany({
      where: {
        OR: [
          { userId: actorId },
          { entityId: { in: [actorId, targetUserId] } },
        ],
      },
    })
    .catch(() => undefined);
  await prisma.user
    .deleteMany({ where: { id: { in: [actorId, targetUserId] } } })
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

  it("records the created user's name and email in the audit log", async () => {
    const email = `audited-user-${suffix}@example.test`;
    const name = "Audited New User";
    let createdUserId = "";
    try {
      const result = await addUserAction(
        undefined,
        form({
          name,
          email,
          password: "new-user-password-12345",
          roleId: actorRoleId,
        }),
      );
      expect(result).toMatchObject({ ok: true });
      const created = await prisma.user.findUniqueOrThrow({ where: { email } });
      createdUserId = created.id;
      const audit = await prisma.auditLog.findFirst({
        where: { action: "CREATE_USER", entityId: createdUserId },
        orderBy: { createdAt: "desc" },
      });
      expect(audit?.meta).toMatchObject({ name, email });
    } finally {
      if (createdUserId) {
        await prisma.auditLog
          .deleteMany({
            where: { entityId: createdUserId, action: "CREATE_USER" },
          })
          .catch(() => undefined);
        await prisma.user
          .deleteMany({ where: { id: createdUserId } })
          .catch(() => undefined);
      }
    }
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
      message: "Password must be 12–200 characters.",
    });
    expect(
      await resetPasswordAction(
        undefined,
        form({ userId: actorId, password: "x".repeat(201) }),
      ),
    ).toEqual({
      ok: false,
      message: "Password must be 12–200 characters.",
    });
    expect(
      await resetPasswordAction(
        undefined,
        form({ userId: "missing-user", password: "long-enough-password" }),
      ),
    ).toEqual({ ok: false, message: "That user no longer exists." });
  });

  it("allows a full-scope actor to manage a same-scope user", async () => {
    expect(
      await changeRoleAction(
        undefined,
        form({ userId: targetUserId, roleId: actorRoleId }),
      ),
    ).toMatchObject({ ok: true });

    expect(
      await toggleUserAction(
        undefined,
        form({ userId: targetUserId, disabled: "true" }),
      ),
    ).toMatchObject({ ok: true });
    expect(
      await toggleUserAction(
        undefined,
        form({ userId: targetUserId, disabled: "false" }),
      ),
    ).toMatchObject({ ok: true });

    expect(
      await resetPasswordAction(
        undefined,
        form({
          userId: targetUserId,
          password: "allowed-password-12345",
        }),
      ),
    ).toMatchObject({ ok: true });
    const target = await prisma.user.findUniqueOrThrow({
      where: { id: targetUserId },
    });
    await expect(
      bcrypt.compare("allowed-password-12345", target.passwordHash),
    ).resolves.toBe(true);
  });

  it("blocks a users:manage-only actor from managing a more privileged user", async () => {
    mocks.permissions = [PERMISSIONS.USERS_MANAGE];

    expect(
      await addUserAction(
        undefined,
        form({
          name: "Escalated User",
          email: `escalated-${suffix}@example.test`,
          password: "long-enough-password",
          roleId: actorRoleId,
        }),
      ),
    ).toEqual({
      ok: false,
      message: "You cannot grant or manage permissions you do not have.",
    });
    expect(
      await prisma.user.count({
        where: { email: `escalated-${suffix}@example.test` },
      }),
    ).toBe(0);

    expect(
      await changeRoleAction(
        undefined,
        form({ userId: targetUserId, roleId: actorRoleId }),
      ),
    ).toEqual({
      ok: false,
      message: "You cannot grant or manage permissions you do not have.",
    });

    const passwordBefore = (
      await prisma.user.findUniqueOrThrow({ where: { id: targetUserId } })
    ).passwordHash;
    expect(
      await resetPasswordAction(
        undefined,
        form({
          userId: targetUserId,
          password: "attacker-password-12345",
        }),
      ),
    ).toEqual({
      ok: false,
      message: "You cannot grant or manage permissions you do not have.",
    });
    const target = await prisma.user.findUniqueOrThrow({
      where: { id: targetUserId },
    });
    expect(target.passwordHash).toBe(passwordBefore);

    expect(
      await toggleUserAction(
        undefined,
        form({ userId: targetUserId, disabled: "true" }),
      ),
    ).toEqual({
      ok: false,
      message: "You cannot grant or manage permissions you do not have.",
    });
    expect(
      await deleteUserAction(undefined, form({ userId: targetUserId })),
    ).toEqual({
      ok: false,
      message: "You cannot grant or manage permissions you do not have.",
    });
    expect(
      await prisma.user.findUnique({ where: { id: targetUserId } }),
    ).not.toBeNull();
  });
});
