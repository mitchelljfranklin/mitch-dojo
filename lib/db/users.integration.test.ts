import bcrypt from "bcryptjs";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  changeUserRoleGuarded,
  consumeResetToken,
  createPasswordResetToken,
  createUserGuarded,
  deleteUserGuarded,
  findValidResetToken,
  getLastStaffLoginAt,
  getStaffProfile,
  resetUserPassword,
  resetUserPasswordGuarded,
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
      actorPermissions: [adminPermission],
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
      actorPermissions: [adminPermission],
      adminPermission,
    });
    expect(blocked).toEqual({ ok: false, reason: "last_admin" });

    await makeUser(role.id, { label: "Second Active Admin" });
    const allowed = await setUserDisabledGuarded({
      userId: active.id,
      disabled: true,
      actorId: actor.id,
      actorPermissions: [adminPermission],
      adminPermission,
    });
    expect(allowed).toEqual({ ok: true });
  });

  it("refuses disabling a more privileged user", async () => {
    const adminRole = await makeRole("Guard Admin", [adminPermission]);
    const viewerRole = await makeRole("Guard Viewer", ["students:view"]);
    const target = await makeUser(adminRole.id, { label: "Protected Admin" });
    const actor = await makeUser(viewerRole.id, { label: "Lower Actor" });

    const result = await setUserDisabledGuarded({
      userId: target.id,
      disabled: true,
      actorId: actor.id,
      actorPermissions: ["students:view"],
      adminPermission,
    });

    expect(result).toEqual({ ok: false, reason: "forbidden" });
    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    expect(stored.disabled).toBe(false);
  });

  it("refuses demoting the last active admin and validates roles", async () => {
    const adminRole = await makeRole("Guard Admin", [adminPermission]);
    const viewerRole = await makeRole("Guard Viewer", ["students:view"]);
    const active = await makeUser(adminRole.id, { label: "Active Admin" });
    await makeUser(adminRole.id, { disabled: true, label: "Disabled Admin" });

    const actorPermissions = [adminPermission, "students:view"];
    const blocked = await changeUserRoleGuarded({
      userId: active.id,
      roleId: viewerRole.id,
      actorPermissions,
      adminPermission,
    });
    expect(blocked).toEqual({ ok: false, reason: "last_admin" });

    const missingRole = await changeUserRoleGuarded({
      userId: active.id,
      roleId: "missing-role-id",
      actorPermissions,
      adminPermission,
    });
    expect(missingRole).toEqual({ ok: false, reason: "role_not_found" });

    const missingUser = await changeUserRoleGuarded({
      userId: "missing-user-id",
      roleId: viewerRole.id,
      actorPermissions,
      adminPermission,
    });
    expect(missingUser).toEqual({ ok: false, reason: "not_found" });

    await makeUser(adminRole.id, { label: "Second Active Admin" });
    const allowed = await changeUserRoleGuarded({
      userId: active.id,
      roleId: viewerRole.id,
      actorPermissions,
      adminPermission,
    });
    expect(allowed).toEqual({ ok: true });
  });

  it("refuses assigning a role with permissions the actor does not hold", async () => {
    const managerRole = await makeRole("Guard Manager", ["users:manage"]);
    const adminRole = await makeRole("Guard Admin", [
      "users:manage",
      adminPermission,
    ]);
    const target = await makeUser(managerRole.id, { label: "Manager" });
    await makeUser(adminRole.id, { label: "Existing Admin" });

    const result = await changeUserRoleGuarded({
      userId: target.id,
      roleId: adminRole.id,
      actorPermissions: ["users:manage"],
      adminPermission,
    });

    expect(result).toEqual({ ok: false, reason: "forbidden" });
    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    expect(stored.roleId).toBe(managerRole.id);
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
        actorPermissions: [adminPermission],
        adminPermission,
      }),
      setUserDisabledGuarded({
        userId: second.id,
        disabled: true,
        actorId: actor.id,
        actorPermissions: [adminPermission],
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
      actorPermissions: [adminPermission],
      adminPermission,
    });
    expect(selfDelete).toEqual({ ok: false, reason: "self" });

    const blocked = await deleteUserGuarded({
      userId: active.id,
      actorId: actor.id,
      actorPermissions: [adminPermission],
      adminPermission,
    });
    expect(blocked).toEqual({ ok: false, reason: "last_admin" });

    await makeUser(role.id, { label: "Second Active Admin" });
    const allowed = await deleteUserGuarded({
      userId: active.id,
      actorId: actor.id,
      actorPermissions: [adminPermission],
      adminPermission,
    });
    expect(allowed).toMatchObject({ ok: true });
    expect(
      await prisma.user.findUnique({ where: { id: active.id } }),
    ).toBeNull();
  });

  it("refuses deleting a more privileged user", async () => {
    const adminRole = await makeRole("Guard Admin", [adminPermission]);
    const viewerRole = await makeRole("Guard Viewer", ["students:view"]);
    const target = await makeUser(adminRole.id, { label: "Protected Admin" });
    const actor = await makeUser(viewerRole.id, { label: "Lower Actor" });

    const result = await deleteUserGuarded({
      userId: target.id,
      actorId: actor.id,
      actorPermissions: ["students:view"],
      adminPermission,
    });

    expect(result).toEqual({ ok: false, reason: "forbidden" });
    expect(
      await prisma.user.findUnique({ where: { id: target.id } }),
    ).not.toBeNull();
  });

  it("refuses creating a user with a more privileged role and allows an in-scope role", async () => {
    const adminRole = await makeRole("Guard Admin", [adminPermission]);
    const managerRole = await makeRole("Guard Manager", ["users:manage"]);
    const blockedEmail = `create-blocked-${guardSuffix}@example.test`;

    const blocked = await createUserGuarded({
      name: "Blocked Create",
      email: blockedEmail,
      password: "long-enough-password",
      roleId: adminRole.id,
      actorPermissions: ["users:manage"],
    });

    expect(blocked).toEqual({ ok: false, reason: "forbidden" });
    expect(await prisma.user.count({ where: { email: blockedEmail } })).toBe(0);

    const allowed = await createUserGuarded({
      name: "Allowed Create",
      email: `create-allowed-${guardSuffix}@example.test`,
      password: "long-enough-password",
      roleId: managerRole.id,
      actorPermissions: ["users:manage"],
    });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      createdUserIds.push(allowed.user.id);
      expect(allowed.user.roleId).toBe(managerRole.id);
    }
  });

  it("refuses resetting a more privileged user's password", async () => {
    const adminRole = await makeRole("Guard Admin", [
      "users:manage",
      adminPermission,
    ]);
    const target = await makeUser(adminRole.id, { label: "Protected Admin" });
    await prisma.user.update({
      where: { id: target.id },
      data: { passwordHash: await bcrypt.hash("old-password-12345", 4) },
    });

    const blocked = await resetUserPasswordGuarded({
      userId: target.id,
      password: "attacker-password-12345",
      actorPermissions: ["users:manage"],
    });

    expect(blocked).toEqual({ ok: false, reason: "forbidden" });
    const unchanged = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    await expect(
      bcrypt.compare("old-password-12345", unchanged.passwordHash),
    ).resolves.toBe(true);

    const versionBefore = unchanged.sessionVersion;
    const allowed = await resetUserPasswordGuarded({
      userId: target.id,
      password: "allowed-password-12345",
      actorPermissions: ["users:manage", adminPermission],
    });
    expect(allowed).toEqual({ ok: true });
    const updated = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    await expect(
      bcrypt.compare("allowed-password-12345", updated.passwordHash),
    ).resolves.toBe(true);
    expect(updated.sessionVersion).toBe(versionBefore + 1);
  });

  it("increments sessionVersion when a password is reset or changed", async () => {
    const role = await makeRole("Guard Member", ["profile:view"]);
    const target = await makeUser(role.id, { label: "Password User" });
    await prisma.user.update({
      where: { id: target.id },
      data: {
        passwordHash: await bcrypt.hash("old-password-12345", 4),
        sessionVersion: 4,
      },
    });
    const resetToken = await createPasswordResetToken(target.id);

    await resetUserPassword(target.id, "self-service-password-12345");

    const updated = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    expect(updated.sessionVersion).toBe(5);
    await expect(
      bcrypt.compare("self-service-password-12345", updated.passwordHash),
    ).resolves.toBe(true);
    expect(await findValidResetToken(resetToken)).toBeNull();
    expect(await consumeResetToken(resetToken)).toBeNull();
  });

  it("consumes password reset tokens atomically once", async () => {
    const role = await makeRole("Guard Reset", ["profile:view"]);
    const target = await makeUser(role.id, { label: "Reset User" });
    const rawToken = await createPasswordResetToken(target.id);
    expect(await findValidResetToken(rawToken)).not.toBeNull();

    const results = await Promise.all([
      consumeResetToken(rawToken),
      consumeResetToken(rawToken),
    ]);

    expect(results.filter((value) => value !== null)).toEqual([target.id]);
    expect(await consumeResetToken(rawToken)).toBeNull();
    expect(await findValidResetToken(rawToken)).toBeNull();
  });

  it("keeps only one valid reset token when two are issued concurrently", async () => {
    const role = await makeRole("Guard Reset", ["profile:view"]);
    const target = await makeUser(role.id, { label: "Reset Concurrent" });

    const [first, second] = await Promise.all([
      createPasswordResetToken(target.id),
      createPasswordResetToken(target.id),
    ]);

    const valid = await Promise.all([
      findValidResetToken(first),
      findValidResetToken(second),
    ]);
    expect(valid.filter((user) => user !== null)).toHaveLength(1);
  });

  it("invalidates prior reset tokens on reissue and admin password reset", async () => {
    const role = await makeRole("Guard Reset", ["profile:view"]);
    const target = await makeUser(role.id, { label: "Reset Reissue" });

    const first = await createPasswordResetToken(target.id);
    const second = await createPasswordResetToken(target.id);
    expect(await findValidResetToken(first)).toBeNull();
    expect(await findValidResetToken(second)).not.toBeNull();

    const third = await createPasswordResetToken(target.id);
    const allowed = await resetUserPasswordGuarded({
      userId: target.id,
      password: "admin-password-12345",
      actorPermissions: ["profile:view"],
    });
    expect(allowed).toEqual({ ok: true });
    expect(await findValidResetToken(third)).toBeNull();
    expect(await consumeResetToken(third)).toBeNull();
  });
});
