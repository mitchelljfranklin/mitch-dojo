import { Prisma, type Role } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import {
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_NAMES,
  hasAllPermissions,
  isValidPermission,
} from "@/lib/permissions";

export type RoleWithUserCount = Role & { _count: { users: number } };

export function listRoles() {
  return prisma.role.findMany({
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    include: { _count: { select: { users: true } } },
  });
}

export function getRole(id: string) {
  return prisma.role.findUnique({ where: { id } });
}

export function getRoleByName(name: string) {
  return prisma.role.findUnique({ where: { name } });
}

export function countUsersInRole(roleId: string): Promise<number> {
  return prisma.user.count({ where: { roleId } });
}

function sanitizePermissions(permissions: string[]): string[] {
  return [...new Set(permissions.filter(isValidPermission))];
}

export class RolePermissionError extends Error {
  constructor() {
    super("Role permission denied.");
    this.name = "RolePermissionError";
  }
}

async function lockRoleRow(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "roles" WHERE "id" = ${id} FOR UPDATE
  `;
  return rows.length > 0;
}

export async function createRole(input: {
  name: string;
  description?: string;
  permissions: string[];
  actorPermissions: readonly string[];
}): Promise<Role> {
  const permissions = sanitizePermissions(input.permissions);
  if (!hasAllPermissions(input.actorPermissions, permissions)) {
    throw new RolePermissionError();
  }
  return prisma.role.create({
    data: {
      name: input.name.trim(),
      description: input.description?.trim() || null,
      permissions,
      isSystem: false,
    },
  });
}

export async function updateRole(
  id: string,
  input: {
    name: string;
    description?: string;
    permissions: string[];
    actorPermissions: readonly string[];
  },
): Promise<Role> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockRoleRow(tx, id))) {
      throw new Error("Role not found.");
    }
    const role = await tx.role.findUnique({ where: { id } });
    if (!role) {
      throw new Error("Role not found.");
    }

    if (role.isSystem && role.name === SYSTEM_ROLE_NAMES.ADMIN) {
      throw new Error("The Admin role permissions cannot be changed.");
    }
    const permissions = sanitizePermissions(input.permissions);
    if (
      !hasAllPermissions(input.actorPermissions, role.permissions) ||
      !hasAllPermissions(input.actorPermissions, permissions)
    ) {
      throw new RolePermissionError();
    }

    return tx.role.update({
      where: { id },
      data: {
        name: role.isSystem ? role.name : input.name.trim(),
        description: input.description?.trim() || null,
        permissions,
      },
    });
  });
}

export async function deleteRole(
  id: string,
  actorPermissions: readonly string[],
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    if (!(await lockRoleRow(tx, id))) {
      throw new Error("Role not found.");
    }
    const role = await tx.role.findUnique({
      where: { id },
      include: { _count: { select: { users: true } } },
    });
    if (!role) {
      throw new Error("Role not found.");
    }
    if (role.isSystem) {
      throw new Error("System roles cannot be deleted.");
    }
    if (role._count.users > 0) {
      throw new Error(
        "This role is assigned to one or more users. Reassign them before deleting.",
      );
    }
    if (!hasAllPermissions(actorPermissions, role.permissions)) {
      throw new RolePermissionError();
    }

    await tx.role.delete({ where: { id } });
  });
}

export async function duplicateRole(
  id: string,
  actorPermissions: readonly string[],
): Promise<Role> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockRoleRow(tx, id))) {
      throw new Error("Role not found.");
    }
    const source = await tx.role.findUnique({ where: { id } });
    if (!source) {
      throw new Error("Role not found.");
    }
    if (!hasAllPermissions(actorPermissions, source.permissions)) {
      throw new RolePermissionError();
    }

    const baseName = `${source.name} (copy)`;
    let candidate = baseName;
    let attempt = 2;
    // Names are unique; find the first free "(copy)", "(copy 2)", ... variant.
    while (await tx.role.findUnique({ where: { name: candidate } })) {
      candidate = `${source.name} (copy ${attempt})`;
      attempt += 1;
    }

    return tx.role.create({
      data: {
        name: candidate,
        description: source.description,
        permissions: sanitizePermissions(source.permissions),
        isSystem: false,
      },
    });
  });
}

export async function ensureSystemRoles(): Promise<void> {
  for (const definition of SYSTEM_ROLE_DEFINITIONS) {
    await prisma.role.upsert({
      where: { name: definition.name },
      update: {
        description: definition.description,
        permissions: [...definition.permissions],
        isSystem: true,
      },
      create: {
        name: definition.name,
        description: definition.description,
        permissions: [...definition.permissions],
        isSystem: true,
      },
    });
  }
}

// Grants any permissions the code defines for a system role that are missing
// from the stored row (a union — nothing is revoked), creating the role if it
// is absent. Runs once at server boot so newly added permission keys take
// effect on existing databases after an upgrade, without waiting for a manual
// reseed. Idempotent: after the first run it performs no writes.
export async function convergeSystemRolePermissions(): Promise<void> {
  for (const definition of SYSTEM_ROLE_DEFINITIONS) {
    const role = await prisma.role.findUnique({
      where: { name: definition.name },
      select: { id: true, permissions: true },
    });
    if (!role) {
      await prisma.role.create({
        data: {
          name: definition.name,
          description: definition.description,
          permissions: [...definition.permissions],
          isSystem: true,
        },
      });
      continue;
    }

    const current = new Set(role.permissions);
    const missing = definition.permissions.filter(
      (permission) => !current.has(permission),
    );
    if (missing.length > 0) {
      await prisma.role.update({
        where: { id: role.id },
        data: {
          permissions: sanitizePermissions([...role.permissions, ...missing]),
          isSystem: true,
        },
      });
    }
  }
}
