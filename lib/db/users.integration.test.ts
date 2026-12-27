import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { getLastStaffLoginAt, getStaffProfile } from "@/lib/db/users";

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
