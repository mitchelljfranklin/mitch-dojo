import bcrypt from "bcryptjs";
import { type Prisma, type User } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { AUDIT_ACTIONS } from "@/lib/db/audit";
import { hasAllPermissions } from "@/lib/permissions";
import { generateAccessToken, hashToken } from "@/lib/tokens";

const PASSWORD_SALT_ROUNDS = 12;
const RESET_TOKEN_HOURS = 1;

export function countUsers(): Promise<number> {
  return prisma.user.count();
}

export function listUsers() {
  return prisma.user.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  });
}

export type StaffAccount = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  disabled: boolean;
  createdAt: Date;
  hasLocalPassword: boolean;
};

export async function listStaffAccounts(): Promise<StaffAccount[]> {
  const users = await prisma.user.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      roleId: true,
      role: { select: { name: true } },
      disabled: true,
      createdAt: true,
      passwordHash: true,
    },
  });

  return users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    roleId: user.roleId,
    roleName: user.role.name,
    disabled: user.disabled,
    createdAt: user.createdAt,
    hasLocalPassword: hasLocalPassword(user.passwordHash),
  }));
}

export type UserGuardFailure =
  "not_found" | "self" | "last_admin" | "forbidden";

export type UserGuardResult =
  { ok: true } | { ok: false; reason: UserGuardFailure };

// Serialises admin-guard mutations: locks every active admin row (in a
// deterministic id order) plus the target row, so two simultaneous demotions
// cannot both observe "another admin exists" and leave zero admins.
async function lockAdminGuardRows(
  tx: Prisma.TransactionClient,
  userId: string,
  permission: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT u."id" FROM "users" u
    WHERE u."disabled" = false
      AND EXISTS (
        SELECT 1 FROM "roles" r
        WHERE r."id" = u."roleId" AND ${permission}::text = ANY(r."permissions")
      )
    ORDER BY u."id"
    FOR UPDATE
  `;
  await tx.$queryRaw`
    SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE
  `;
}

async function hasOtherActiveAdmin(
  tx: Prisma.TransactionClient,
  userId: string,
  permission: string,
): Promise<boolean> {
  const others = await tx.user.count({
    where: {
      id: { not: userId },
      disabled: false,
      role: { permissions: { has: permission } },
    },
  });
  return others > 0;
}

async function lockRolePermissions(
  tx: Prisma.TransactionClient,
  roleId: string,
): Promise<string[] | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "roles" WHERE "id" = ${roleId} FOR UPDATE
  `;
  if (rows.length === 0) return null;
  const role = await tx.role.findUnique({
    where: { id: roleId },
    select: { permissions: true },
  });
  return role?.permissions ?? null;
}

export async function setUserDisabledGuarded(input: {
  userId: string;
  disabled: boolean;
  actorId: string | null;
  actorPermissions: readonly string[];
  adminPermission: string;
}): Promise<UserGuardResult> {
  return prisma.$transaction(async (tx) => {
    await lockAdminGuardRows(tx, input.userId, input.adminPermission);
    const target = await tx.user.findUnique({
      where: { id: input.userId },
      select: { disabled: true, roleId: true },
    });
    if (!target) return { ok: false, reason: "not_found" };
    if (input.disabled && input.actorId === input.userId) {
      return { ok: false, reason: "self" };
    }
    const targetPermissions = await lockRolePermissions(tx, target.roleId);
    if (!targetPermissions) return { ok: false, reason: "forbidden" };
    if (!hasAllPermissions(input.actorPermissions, targetPermissions)) {
      return { ok: false, reason: "forbidden" };
    }
    if (
      input.disabled &&
      !target.disabled &&
      targetPermissions.includes(input.adminPermission) &&
      !(await hasOtherActiveAdmin(tx, input.userId, input.adminPermission))
    ) {
      return { ok: false, reason: "last_admin" };
    }
    await tx.user.update({
      where: { id: input.userId },
      data: { disabled: input.disabled },
    });
    return { ok: true };
  });
}

export type ChangeRoleGuardResult =
  { ok: true } | { ok: false; reason: UserGuardFailure | "role_not_found" };

export async function changeUserRoleGuarded(input: {
  userId: string;
  roleId: string;
  actorPermissions: readonly string[];
  adminPermission: string;
}): Promise<ChangeRoleGuardResult> {
  return prisma.$transaction(async (tx) => {
    await lockAdminGuardRows(tx, input.userId, input.adminPermission);
    const target = await tx.user.findUnique({
      where: { id: input.userId },
      select: { disabled: true, roleId: true },
    });
    if (!target) return { ok: false, reason: "not_found" };

    const roleIds = [...new Set([target.roleId, input.roleId])].sort();
    const permissionsByRole = new Map<string, string[]>();
    for (const roleId of roleIds) {
      const permissions = await lockRolePermissions(tx, roleId);
      if (permissions) permissionsByRole.set(roleId, permissions);
    }
    const targetPermissions = permissionsByRole.get(target.roleId);
    const nextPermissions = permissionsByRole.get(input.roleId);
    if (!nextPermissions) return { ok: false, reason: "role_not_found" };
    if (!targetPermissions) return { ok: false, reason: "forbidden" };
    if (
      !hasAllPermissions(input.actorPermissions, targetPermissions) ||
      !hasAllPermissions(input.actorPermissions, nextPermissions)
    ) {
      return { ok: false, reason: "forbidden" };
    }

    const wasActiveAdmin =
      !target.disabled && targetPermissions.includes(input.adminPermission);
    const staysActiveAdmin = nextPermissions.includes(input.adminPermission);
    if (
      wasActiveAdmin &&
      !staysActiveAdmin &&
      !(await hasOtherActiveAdmin(tx, input.userId, input.adminPermission))
    ) {
      return { ok: false, reason: "last_admin" };
    }
    await tx.user.update({
      where: { id: input.userId },
      data: { roleId: input.roleId },
    });
    return { ok: true };
  });
}

export type DeleteUserGuardResult =
  { ok: true; email: string } | { ok: false; reason: UserGuardFailure };

export async function deleteUserGuarded(input: {
  userId: string;
  actorId: string | null;
  actorPermissions: readonly string[];
  adminPermission: string;
}): Promise<DeleteUserGuardResult> {
  return prisma.$transaction(async (tx) => {
    await lockAdminGuardRows(tx, input.userId, input.adminPermission);
    const target = await tx.user.findUnique({
      where: { id: input.userId },
      select: { email: true, disabled: true, roleId: true },
    });
    if (!target) return { ok: false, reason: "not_found" };
    if (input.actorId === input.userId) return { ok: false, reason: "self" };
    const targetPermissions = await lockRolePermissions(tx, target.roleId);
    if (!targetPermissions) return { ok: false, reason: "forbidden" };
    if (!hasAllPermissions(input.actorPermissions, targetPermissions)) {
      return { ok: false, reason: "forbidden" };
    }
    const wasActiveAdmin =
      !target.disabled && targetPermissions.includes(input.adminPermission);
    if (
      wasActiveAdmin &&
      !(await hasOtherActiveAdmin(tx, input.userId, input.adminPermission))
    ) {
      return { ok: false, reason: "last_admin" };
    }
    await tx.user.delete({ where: { id: input.userId } });
    return { ok: true, email: target.email };
  });
}

export async function resetUserPassword(
  id: string,
  password: string,
): Promise<void> {
  const passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);
  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    }),
    prisma.passwordResetToken.deleteMany({ where: { userId: id } }),
  ]);
}

export type ResetUserPasswordGuardResult =
  { ok: true } | { ok: false; reason: "not_found" | "forbidden" };

export async function resetUserPasswordGuarded(input: {
  userId: string;
  password: string;
  actorPermissions: readonly string[];
}): Promise<ResetUserPasswordGuardResult> {
  const passwordHash = await bcrypt.hash(input.password, PASSWORD_SALT_ROUNDS);
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "users" WHERE "id" = ${input.userId} FOR UPDATE
    `;
    if (rows.length === 0) {
      return { ok: false, reason: "not_found" };
    }
    const target = await tx.user.findUnique({
      where: { id: input.userId },
      select: { roleId: true },
    });
    if (!target) {
      return { ok: false, reason: "not_found" };
    }
    const targetPermissions = await lockRolePermissions(tx, target.roleId);
    if (
      !targetPermissions ||
      !hasAllPermissions(input.actorPermissions, targetPermissions)
    ) {
      return { ok: false, reason: "forbidden" };
    }
    await tx.user.update({
      where: { id: input.userId },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    });
    await tx.passwordResetToken.deleteMany({
      where: { userId: input.userId },
    });
    return { ok: true };
  });
}

export function findUserByEmail(email: string): Promise<User | null> {
  return prisma.user.findUnique({ where: { email: email.toLowerCase() } });
}

export function hasLocalPassword(passwordHash: string): boolean {
  return (passwordHash ?? "").trim().length > 0;
}

export async function getUserAuthInfo(
  userId: string,
): Promise<{ hasLocalPassword: boolean } | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!user) {
    return null;
  }
  return { hasLocalPassword: hasLocalPassword(user.passwordHash) };
}

export type StaffProfile = {
  id: string;
  name: string;
  email: string;
  roleName: string;
  permissions: string[];
  hasLocalPassword: boolean;
};

export async function getStaffProfile(
  userId: string,
): Promise<StaffProfile | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
      role: { select: { name: true, permissions: true } },
    },
  });
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    roleName: user.role.name,
    permissions: user.role.permissions,
    hasLocalPassword: hasLocalPassword(user.passwordHash),
  };
}

// The latest LOGIN audit row for a staff member; null when no sign-in has
// been recorded yet (the profile shows a "Not recorded yet" fallback).
export async function getLastStaffLoginAt(
  userId: string,
): Promise<Date | null> {
  const row = await prisma.auditLog.findFirst({
    where: { userId, action: AUDIT_ACTIONS.LOGIN },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  return row?.createdAt ?? null;
}

export async function createUser(input: {
  name: string;
  email: string;
  password: string;
  roleId: string;
}): Promise<User> {
  const passwordHash = await bcrypt.hash(input.password, PASSWORD_SALT_ROUNDS);

  return prisma.user.create({
    data: {
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash,
      roleId: input.roleId,
    },
  });
}

export async function createInitialAdminGuarded(input: {
  name: string;
  email: string;
  password: string;
  roleId: string;
}): Promise<User | null> {
  const passwordHash = await bcrypt.hash(input.password, PASSWORD_SALT_ROUNDS);
  return prisma.$transaction(async (tx) => {
    // The Admin role row is a stable lock shared by concurrent first-run
    // requests, serialising the zero-user check and admin creation.
    await tx.$queryRaw`
      SELECT "id" FROM "roles" WHERE "id" = ${input.roleId} FOR UPDATE
    `;
    if ((await tx.user.count()) > 0) {
      return null;
    }
    return tx.user.create({
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash,
        roleId: input.roleId,
      },
    });
  });
}

export type CreateUserGuardResult =
  | { ok: true; user: User }
  | { ok: false; reason: "role_not_found" | "forbidden" };

export async function createUserGuarded(input: {
  name: string;
  email: string;
  password: string;
  roleId: string;
  actorPermissions: readonly string[];
}): Promise<CreateUserGuardResult> {
  const passwordHash = await bcrypt.hash(input.password, PASSWORD_SALT_ROUNDS);
  return prisma.$transaction(async (tx) => {
    const rolePermissions = await lockRolePermissions(tx, input.roleId);
    if (!rolePermissions) {
      return { ok: false, reason: "role_not_found" };
    }
    if (!hasAllPermissions(input.actorPermissions, rolePermissions)) {
      return { ok: false, reason: "forbidden" };
    }
    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash,
        roleId: input.roleId,
      },
    });
    return { ok: true, user };
  });
}

// A fixed bcrypt hash (of an arbitrary throwaway string) compared against
// when no user matches, so an unknown account costs about the same time as a
// wrong password and can't be enumerated by response timing.
const DUMMY_PASSWORD_HASH =
  "$2b$12$iIIOOjp9GGWAgglEGtVJBOhQmPdNs1ftN248IlXiiyu6rIU979Owq";

export async function verifyUserCredentials(
  email: string,
  password: string,
): Promise<User | null> {
  const user = await findUserByEmail(email);
  const passwordHash =
    user && hasLocalPassword(user.passwordHash)
      ? user.passwordHash
      : DUMMY_PASSWORD_HASH;
  const isPasswordValid = await bcrypt.compare(password, passwordHash);
  if (!user || !hasLocalPassword(user.passwordHash) || !isPasswordValid) {
    return null;
  }

  return user;
}

export async function createPasswordResetToken(
  userId: string,
): Promise<string> {
  const rawToken = generateAccessToken();
  const expiresAt = new Date(Date.now() + RESET_TOKEN_HOURS * 60 * 60 * 1000);
  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE
    `;
    if (rows.length === 0) {
      throw new Error("User not found.");
    }
    await tx.passwordResetToken.deleteMany({ where: { userId } });
    await tx.passwordResetToken.create({
      data: {
        userId,
        tokenHash: hashToken(rawToken),
        expiresAt,
      },
    });
  });
  return rawToken;
}

export async function consumeResetToken(
  rawToken: string,
): Promise<string | null> {
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const record = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, used: true, expiresAt: true },
    });
    if (!record || record.used || record.expiresAt <= now) return null;

    const consumed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, used: false, expiresAt: { gt: now } },
      data: { used: true },
    });
    return consumed.count === 1 ? record.userId : null;
  });
}

export async function findValidResetToken(
  rawToken: string,
): Promise<User | null> {
  const tokenHash = hashToken(rawToken);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
  if (!record || record.used || record.expiresAt < new Date()) {
    return null;
  }
  return record.user;
}
