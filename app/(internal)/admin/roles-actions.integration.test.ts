import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  userId: "",
  permissions: [] as string[],
  redirect: vi.fn((url: string) => {
    const error = new Error("NEXT_REDIRECT") as Error & { digest: string };
    error.digest = url;
    throw error;
  }),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: mocks.userId,
    permissions: mocks.permissions,
  }),
  getCurrentUser: async () => ({ id: mocks.userId }),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

const {
  createRoleAction,
  updateRoleAction,
  duplicateRoleAction,
  deleteRoleAction,
} = await import("@/lib/actions/roles");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);
const forbiddenMessage =
  "You cannot grant or manage permissions you do not have.";

let actorId = "";
let actorRoleId = "";

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const role = await prisma.role.create({
    data: {
      name: `Role Actions Actor ${suffix}`,
      permissions: [PERMISSIONS.ROLES_MANAGE],
      isSystem: false,
    },
  });
  actorRoleId = role.id;
  const actor = await prisma.user.create({
    data: {
      email: `roles-actions-${suffix}@example.test`,
      name: "Role Actions Actor",
      passwordHash: "not-used",
      roleId: role.id,
    },
  });
  actorId = actor.id;
  mocks.userId = actor.id;
  mocks.permissions = [PERMISSIONS.ROLES_MANAGE];
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.auditLog
    .deleteMany({ where: { userId: actorId } })
    .catch(() => undefined);
  await prisma.user
    .deleteMany({ where: { id: actorId } })
    .catch(() => undefined);
  await prisma.role
    .deleteMany({ where: { name: { startsWith: `Role Actions ` } } })
    .catch(() => undefined);
  if (actorRoleId) {
    await prisma.role
      .deleteMany({ where: { id: actorRoleId } })
      .catch(() => undefined);
  }
  await prisma.$disconnect();
});

function form(values: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) {
      for (const entry of value) data.append(key, entry);
    } else {
      data.append(key, value);
    }
  }
  return data;
}

async function redirectUrl(action: () => Promise<void>): Promise<string> {
  try {
    await action();
  } catch (error: unknown) {
    if (error instanceof Error && "digest" in error) {
      return String((error as Error & { digest: string }).digest);
    }
    throw error;
  }
  throw new Error("Expected a redirect");
}

describe.skipIf(!hasTestDatabase)("role actions privilege boundary", () => {
  it("refuses creating a role with permissions the actor lacks", async () => {
    const name = `Role Actions Escalated ${suffix}`;
    const result = await createRoleAction(
      undefined,
      form({
        name,
        description: "",
        permissions: [PERMISSIONS.SETTINGS_MANAGE],
      }),
    );

    expect(result).toEqual({ ok: false, message: forbiddenMessage });
    expect(await prisma.role.findUnique({ where: { name } })).toBeNull();
  });

  it("allows creating a role within the actor's permissions", async () => {
    const name = `Role Actions Allowed ${suffix}`;
    const result = await createRoleAction(
      undefined,
      form({
        name,
        description: "Within actor scope",
        permissions: [PERMISSIONS.ROLES_MANAGE],
      }),
    );

    expect(result).toMatchObject({ ok: true });
    expect(await prisma.role.findUnique({ where: { name } })).not.toBeNull();
  });

  it("refuses editing a more privileged role", async () => {
    const role = await prisma.role.create({
      data: {
        name: `Role Actions Privileged ${suffix}`,
        permissions: [PERMISSIONS.SETTINGS_MANAGE],
        isSystem: false,
      },
    });

    const result = await updateRoleAction(
      undefined,
      form({
        roleId: role.id,
        name: `Role Actions Renamed ${suffix}`,
        description: "",
        permissions: [PERMISSIONS.ROLES_MANAGE],
      }),
    );

    expect(result).toEqual({ ok: false, message: forbiddenMessage });
    const stored = await prisma.role.findUniqueOrThrow({
      where: { id: role.id },
    });
    expect(stored.permissions).toEqual([PERMISSIONS.SETTINGS_MANAGE]);
    expect(stored.name).toBe(`Role Actions Privileged ${suffix}`);
  });

  it("allows editing a role within the actor's permissions", async () => {
    const role = await prisma.role.create({
      data: {
        name: `Role Actions Editable ${suffix}`,
        permissions: [PERMISSIONS.ROLES_MANAGE],
        isSystem: false,
      },
    });

    const result = await updateRoleAction(
      undefined,
      form({
        roleId: role.id,
        name: `Role Actions Editable Renamed ${suffix}`,
        description: "Updated description",
        permissions: [PERMISSIONS.ROLES_MANAGE],
      }),
    );

    expect(result).toMatchObject({ ok: true });
    const stored = await prisma.role.findUniqueOrThrow({
      where: { id: role.id },
    });
    expect(stored.name).toBe(`Role Actions Editable Renamed ${suffix}`);
    expect(stored.description).toBe("Updated description");
  });

  it("refuses adding permissions beyond the actor's own set", async () => {
    const role = await prisma.role.create({
      data: {
        name: `Role Actions Manager ${suffix}`,
        permissions: [PERMISSIONS.ROLES_MANAGE],
        isSystem: false,
      },
    });

    const result = await updateRoleAction(
      undefined,
      form({
        roleId: role.id,
        name: `Role Actions Manager ${suffix}`,
        description: "Escalated",
        permissions: [PERMISSIONS.ROLES_MANAGE, PERMISSIONS.SETTINGS_MANAGE],
      }),
    );

    expect(result).toEqual({ ok: false, message: forbiddenMessage });
    const stored = await prisma.role.findUniqueOrThrow({
      where: { id: role.id },
    });
    expect(stored.permissions).toEqual([PERMISSIONS.ROLES_MANAGE]);
  });

  it("allows duplicating and deleting a role within the actor's permissions", async () => {
    const role = await prisma.role.create({
      data: {
        name: `Role Actions Manageable ${suffix}`,
        description: "Manageable custom role",
        permissions: [PERMISSIONS.ROLES_MANAGE],
        isSystem: false,
      },
    });

    await duplicateRoleAction(form({ roleId: role.id }));
    const copy = await prisma.role.findFirst({
      where: { name: `Role Actions Manageable ${suffix} (copy)` },
    });
    expect(copy?.permissions).toEqual([PERMISSIONS.ROLES_MANAGE]);
    expect(
      await prisma.auditLog.count({
        where: {
          userId: actorId,
          action: "DUPLICATE_ROLE",
          entityId: copy?.id,
        },
      }),
    ).toBe(1);

    if (copy) {
      await prisma.role.delete({ where: { id: copy.id } });
    }
    await deleteRoleAction(form({ roleId: role.id }));
    expect(await prisma.role.findUnique({ where: { id: role.id } })).toBeNull();
    expect(
      await prisma.auditLog.count({
        where: { userId: actorId, action: "DELETE_ROLE", entityId: role.id },
      }),
    ).toBe(1);
  });

  it("refuses duplicating a more privileged role", async () => {
    const role = await prisma.role.create({
      data: {
        name: `Role Actions Source ${suffix}`,
        permissions: [PERMISSIONS.SETTINGS_MANAGE],
        isSystem: false,
      },
    });

    const url = await redirectUrl(() =>
      duplicateRoleAction(form({ roleId: role.id })),
    );

    expect(url).toContain("roleError=");
    expect(decodeURIComponent(url)).toContain(forbiddenMessage);
    const copies = await prisma.role.count({
      where: { name: { startsWith: `Role Actions Source ${suffix} (copy)` } },
    });
    expect(copies).toBe(0);
  });

  it("refuses deleting a more privileged role", async () => {
    const role = await prisma.role.create({
      data: {
        name: `Role Actions Delete Protected ${suffix}`,
        permissions: [PERMISSIONS.SETTINGS_MANAGE],
        isSystem: false,
      },
    });

    const url = await redirectUrl(() =>
      deleteRoleAction(form({ roleId: role.id })),
    );

    expect(url).toContain("roleError=");
    expect(decodeURIComponent(url)).toContain(forbiddenMessage);
    expect(
      await prisma.role.findUnique({ where: { id: role.id } }),
    ).not.toBeNull();
  });
});
