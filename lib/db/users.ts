import bcrypt from "bcryptjs";
import { type User } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { generateAccessToken, hashToken } from "@/lib/tokens";

const PASSWORD_SALT_ROUNDS = 12;
const RESET_TOKEN_HOURS = 1;

export function countUsers(): Promise<number> {
  return prisma.user.count();
}

export function countUsersWithPermission(permission: string): Promise<number> {
  return prisma.user.count({
    where: { disabled: false, role: { permissions: { has: permission } } },
  });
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

export function toggleUserDisabled(id: string, disabled: boolean) {
  return prisma.user.update({ where: { id }, data: { disabled } });
}

export function changeUserRole(id: string, roleId: string) {
  return prisma.user.update({ where: { id }, data: { roleId } });
}

export function deleteUser(id: string) {
  return prisma.user.delete({ where: { id } });
}

export function countAdminsExcluding(
  userId: string,
  permission: string,
): Promise<number> {
  return prisma.user.count({
    where: {
      id: { not: userId },
      role: { permissions: { has: permission } },
    },
  });
}

export async function resetUserPassword(
  id: string,
  password: string,
): Promise<void> {
  const passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);
  await prisma.user.update({ where: { id }, data: { passwordHash } });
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
  createdAt: Date;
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
      createdAt: true,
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
    createdAt: user.createdAt,
  };
}

// The latest LOGIN audit row for a staff member; null when no sign-in has
// been recorded yet (the profile shows a "Not recorded yet" fallback).
export async function getLastStaffLoginAt(
  userId: string,
): Promise<Date | null> {
  const row = await prisma.auditLog.findFirst({
    where: { userId, action: "LOGIN" },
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
  if (!user) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    return null;
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    return null;
  }

  return user;
}

export async function createPasswordResetToken(
  userId: string,
): Promise<string> {
  const rawToken = generateAccessToken();
  const expiresAt = new Date(Date.now() + RESET_TOKEN_HOURS * 60 * 60 * 1000);
  await prisma.passwordResetToken.create({
    data: {
      userId,
      tokenHash: hashToken(rawToken),
      expiresAt,
    },
  });
  return rawToken;
}

export async function consumeResetToken(
  rawToken: string,
): Promise<string | null> {
  const tokenHash = hashToken(rawToken);
  return prisma.$transaction(async (tx) => {
    const record = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
    });
    if (!record) return null;
    if (record.used) return null;
    if (record.expiresAt < new Date()) return null;

    await tx.passwordResetToken.update({
      where: { id: record.id },
      data: { used: true },
    });

    return record.userId;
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
