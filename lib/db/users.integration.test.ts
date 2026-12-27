import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  changeUserRoleGuarded,
  deleteUserGuarded,
  getLastStaffLoginAt,
  getStaffProfile,
  setUserDisabledGuarded,
} from "@/lib/db/users";

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let roleId: string;
let userId: string;
let ssoUserId: string;

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const role = await prisma.role.create({
    data: {
      name: `Profile Test ${suffix}`,
      permissions: ["profile:view", "students:view"],
      isSystem: false,
    },
    select: { id: true },
  });
  roleId = role.id;
  const user = await prisma.user.create({
    data: {
      name: "Profile Staff",
      email: `profile-staff-${suffix}@example.test`,
      passwordHash: "local-hash-placeholder",
      roleId,
    },
    select: { id: true },
  });
  userId = user.id;
  const ssoUser = await prisma.user.create({
    data: {
      name: "SSO Staff",
      email: `profile-sso-${suffix}@example.test`,
      passwordHash: "",
      roleId,
    },
    select: { id: true },
  });
  ssoUserId = ssoUser.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.auditLog.deleteMany({
    where: { userId: { in: [userId, ssoUserId] } },
  });
  await prisma.user.deleteMany({ where: { id: { in: [userId, ssoUserId] } } });
  await prisma.role.delete({ where: { id: roleId } }).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("staff profile data", () => {
  it("returns profile details and local-password state", async () => {
    const profile = await getStaffProfile(userId);
    expect(profile).toMatchObject({
      id: userId,
      name: "Profile Staff",
      email: `profile-staff-${suffix}@example.test`,
      roleName: `Profile Test ${suffix}`,
      permissions: ["profile:view", "students:view"],
      hasLocalPassword: true,
    });
    expect((await getStaffProfile(ssoUserId))?.hasLocalPassword).toBe(false);
    expect(await getStaffProfile("missing-user")).toBeNull();
  });

  it("returns the latest LOGIN audit timestamp only", async () => {
    expect(await getLastStaffLoginAt(userId)).toBeNull();

    const earlier = new Date("2026-01-01T09:00:00.000Z");
    const latest = new Date("2026-02-01T09:00:00.000Z");
    await prisma.auditLog.createMany({
      data: [
        { userId, action: "LOGIN", createdAt: earlier },
        { userId, action: "UPDATE_PROFILE", createdAt: latest },
        { userId, action: "LOGIN", createdAt: latest },
        {
          userId: ssoUserId,
          action: "LOGIN",
          createdAt: new Date("2026-03-01T09:00:00.000Z"),
        },
      ],
    });

    expect((await getLastStaffLoginAt(userId))?.toISOString()).toBe(
      latest.toISOString(),
    );
    expect(await getLastStaffLoginAt("missing-user")).toBeNull();
  });
});

const hasGuardTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const guardSuffix = Date.now().toString(36);
const adminPermission = `test:admin:${guardSuffix}`;

let counter = 0;
const createdUserIds: string[] = [];
const createdRoleIds: string[] = [];

async function makeRole(name: string, permissions: string[]) {
  const role = await prisma.role.create({
    data: {
      name: `${name} ${guardSuffix} ${counter++}`,
      permissions,
      isSystem: false,
    },
  });
  createdRoleIds.push(role.id);
  return role;
}

async function makeUser(
  roleId: string,
  options: { disabled?: boolean; label?: string } = {},
) {
  const user = await prisma.user.create({
    data: {
      name: options.label ?? `Guard User ${counter}`,
      email: `guard-${guardSuffix}-${counter++}@example.test`,
      passwordHash: "not-used",
      roleId,
      disabled: options.disabled ?? false,
    },
  });
  createdUserIds.push(user.id);
  return user;
}

afterEach(async () => {
  if (!hasGuardTestDatabase) return;
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    createdUserIds.length = 0;
  }
  if (createdRoleIds.length > 0) {
    await prisma.role.deleteMany({ where: { id: { in: createdRoleIds } } });
    createdRoleIds.length = 0;
  }
});

describe.skipIf(!hasGuardTestDatabase)("user admin guards", () => {
  it("refuses self-disable", async () => {
    const role = await makeRole("Guard Admin", [adminPermission]);
    const admin = await makeUser(role.id, { label: "Self" });

    const result = await setUserDisabledGuarded({
      userId: admin.id,
      disabled: true,
      actorId: admin.id,
      adminPermission,
    });
    expect(result).toEqual({ ok: false, reason: "self" });
    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: admin.id },
    });
    expect(stored.disabled).toBe(false);
  });

  it("refuses disabling the last active admin even when a disabled admin exists", async () => {
    const role = await makeRole("Guard Admin", [adminPermission]);
    const viewerRole = await makeRole("Guard Viewer", ["students:view"]);
    const active = await makeUser(role.id, { label: "Active Admin" });
    await makeUser(role.id, { disabled: true, label: "Disabled Admin" });
    const actor = await makeUser(viewerRole.id, { label: "Actor" });

    const blocked = await setUserDisabledGuarded({
      userId: active.id,
      disabled: true,
      actorId: actor.id,
      adminPermission,
    });
    expect(blocked).toEqual({ ok: false, reason: "last_admin" });

    await makeUser(role.id, { label: "Second Active Admin" });
    const allowed = await setUserDisabledGuarded({
      userId: active.id,
      disabled: true,
      actorId: actor.id,
      adminPermission,
    });
    expect(allowed).toEqual({ ok: true });
  });

  it("refuses demoting the last active admin and validates roles", async () => {
    const adminRole = await makeRole("Guard Admin", [adminPermission]);
    const viewerRole = await makeRole("Guard Viewer", ["students:view"]);
    const active = await makeUser(adminRole.id, { label: "Active Admin" });
    await makeUser(adminRole.id, { disabled: true, label: "Disabled Admin" });

    const blocked = await changeUserRoleGuarded({
      userId: active.id,
      roleId: viewerRole.id,
      adminPermission,
    });
    expect(blocked).toEqual({ ok: false, reason: "last_admin" });

    const missingRole = await changeUserRoleGuarded({
      userId: active.id,
      roleId: "missing-role-id",
      adminPermission,
    });
    expect(missingRole).toEqual({ ok: false, reason: "role_not_found" });

    const missingUser = await changeUserRoleGuarded({
      userId: "missing-user-id",
      roleId: viewerRole.id,
      adminPermission,
    });
    expect(missingUser).toEqual({ ok: false, reason: "not_found" });

    await makeUser(adminRole.id, { label: "Second Active Admin" });
    const allowed = await changeUserRoleGuarded({
      userId: active.id,
      roleId: viewerRole.id,
      adminPermission,
    });
    expect(allowed).toEqual({ ok: true });
  });

  it("serialises concurrent demotions so two admins cannot both drop below one", async () => {
    const adminRole = await makeRole("Guard Admin", [adminPermission]);
    const viewerRole = await makeRole("Guard Viewer", ["students:view"]);
    const first = await makeUser(adminRole.id, { label: "First Admin" });
    const second = await makeUser(adminRole.id, { label: "Second Admin" });
    const actor = await makeUser(viewerRole.id, { label: "Actor" });

    const results = await Promise.all([
      setUserDisabledGuarded({
        userId: first.id,
        disabled: true,
        actorId: actor.id,
        adminPermission,
      }),
      setUserDisabledGuarded({
        userId: second.id,
        disabled: true,
        actorId: actor.id,
        adminPermission,
      }),
    ]);
    const succeeded = results.filter((result) => result.ok).length;
    const blocked = results.filter(
      (result) => !result.ok && result.reason === "last_admin",
    ).length;
    expect(succeeded).toBe(1);
    expect(blocked).toBe(1);
    const remainingAdmins = await prisma.user.count({
      where: {
        id: { in: [first.id, second.id] },
        disabled: false,
        roleId: adminRole.id,
      },
    });
    expect(remainingAdmins).toBe(1);
  });

  it("refuses deleting the last active admin or yourself", async () => {
    const role = await makeRole("Guard Admin", [adminPermission]);
    const viewerRole = await makeRole("Guard Viewer", ["students:view"]);
    const active = await makeUser(role.id, { label: "Active Admin" });
    await makeUser(role.id, { disabled: true, label: "Disabled Admin" });
    const actor = await makeUser(viewerRole.id, { label: "Actor" });

    const selfDelete = await deleteUserGuarded({
      userId: active.id,
      actorId: active.id,
      adminPermission,
    });
    expect(selfDelete).toEqual({ ok: false, reason: "self" });

    const blocked = await deleteUserGuarded({
      userId: active.id,
      actorId: actor.id,
      adminPermission,
    });
    expect(blocked).toEqual({ ok: false, reason: "last_admin" });

    await makeUser(role.id, { label: "Second Active Admin" });
    const allowed = await deleteUserGuarded({
      userId: active.id,
      actorId: actor.id,
      adminPermission,
    });
    expect(allowed).toMatchObject({ ok: true });
    expect(
      await prisma.user.findUnique({ where: { id: active.id } }),
    ).toBeNull();
  });
});
