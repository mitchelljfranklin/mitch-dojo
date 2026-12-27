import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import bcrypt from "bcryptjs";

import { prisma } from "@/lib/prisma";

const mocks = vi.hoisted(() => ({
  user: {
    id: "",
    name: "Stale JWT Name",
    email: "",
    roleName: "Viewer",
    permissions: [] as string[],
  },
  signOut: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));
vi.mock("@/lib/auth", () => ({
  requirePermission: async () => mocks.user,
  getCurrentUser: async () => mocks.user,
  signOut: mocks.signOut,
}));

const { updateProfileAction } = await import("./profile");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);
const password = "profile-password-1234";

let roleId: string;
let userId: string;

function detailsForm(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const role = await prisma.role.create({
    data: {
      name: `Profile Action ${suffix}`,
      permissions: [],
      isSystem: false,
    },
    select: { id: true },
  });
  roleId = role.id;
  const user = await prisma.user.create({
    data: {
      name: "Stored Name",
      email: `profile-action-${suffix}@example.test`,
      passwordHash: await bcrypt.hash(password, 10),
      roleId,
    },
    select: { id: true },
  });
  userId = user.id;
  mocks.user.id = userId;
  mocks.user.email = `profile-action-${suffix}@example.test`;
});

beforeEach(() => {
  mocks.signOut.mockReset();
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.auditLog.deleteMany({ where: { userId } });
  await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
  await prisma.role.delete({ where: { id: roleId } }).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("updateProfileAction", () => {
  it("saves a name-only change without a password and compares against the stored name", async () => {
    // Same name as the stored row (JWT still has the stale name): no write/audit.
    const unchanged = await updateProfileAction(
      undefined,
      detailsForm({
        name: "Stored Name",
        email: `profile-action-${suffix}@example.test`,
      }),
    );
    expect(unchanged?.ok).toBe(true);
    expect(
      await prisma.auditLog.count({
        where: { userId, action: "UPDATE_PROFILE" },
      }),
    ).toBe(0);

    const renamed = await updateProfileAction(
      undefined,
      detailsForm({
        name: "Renamed Staff",
        email: `profile-action-${suffix}@example.test`,
      }),
    );
    expect(renamed?.ok).toBe(true);
    const row = await prisma.user.findUnique({ where: { id: userId } });
    expect(row?.name).toBe("Renamed Staff");
    expect(
      await prisma.auditLog.count({
        where: { userId, action: "UPDATE_PROFILE" },
      }),
    ).toBe(1);
  });

  it("requires the current password to change the sign-in email", async () => {
    const newEmail = `profile-action-new-${suffix}@example.test`;
    const missing = await updateProfileAction(
      undefined,
      detailsForm({
        name: "Renamed Staff",
        email: newEmail,
      }),
    );
    expect(missing).toMatchObject({ ok: false });
    expect(
      (await prisma.user.findUnique({ where: { id: userId } }))?.email,
    ).toBe(`profile-action-${suffix}@example.test`);

    const wrong = await updateProfileAction(
      undefined,
      detailsForm({
        name: "Renamed Staff",
        email: newEmail,
        currentPassword: "wrong-password-0000",
      }),
    );
    expect(wrong).toMatchObject({ ok: false });
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(
      (await prisma.user.findUnique({ where: { id: userId } }))?.email,
    ).toBe(`profile-action-${suffix}@example.test`);
  });

  it("updates the email after password confirmation and signs out", async () => {
    const newEmail = `profile-action-new-${suffix}@example.test`;
    const result = await updateProfileAction(
      undefined,
      detailsForm({
        name: "Renamed Staff",
        email: newEmail,
        currentPassword: password,
      }),
    );
    expect(result?.ok).toBe(true);
    expect(
      (await prisma.user.findUnique({ where: { id: userId } }))?.email,
    ).toBe(newEmail);
    expect(mocks.signOut).toHaveBeenCalledWith({
      redirectTo: "/login?updated=1",
    });
  });
});
