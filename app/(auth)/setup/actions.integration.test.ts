import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/db/roles";

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(async () => undefined),
}));

vi.mock("@/lib/auth", () => ({ signIn: mocks.signIn }));
vi.mock("next-auth", () => ({
  AuthError: class AuthError extends Error {},
}));

const { createInitialAdmin } = await import("./actions");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);
const firstEmail = `setup-first-${suffix}@example.test`;
const secondEmail = `setup-second-${suffix}@example.test`;

function form(name: string, email: string, password: string): FormData {
  const data = new FormData();
  data.set("name", name);
  data.set("email", email);
  data.set("password", password);
  return data;
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const existing = await prisma.user.findMany({ select: { id: true } });
  if (existing.length > 0) {
    await prisma.user.deleteMany({
      where: { id: { in: existing.map((user) => user.id) } },
    });
  }
});

async function cleanup(): Promise<void> {
  if (!hasTestDatabase) return;
  const users = await prisma.user.findMany({
    where: { email: { in: [firstEmail, secondEmail] } },
    select: { id: true },
  });
  const ids = users.map((user) => user.id);
  if (ids.length > 0) {
    await prisma.auditLog.deleteMany({
      where: {
        OR: [{ userId: { in: ids } }, { entityId: { in: ids } }],
      },
    });
    const deleted = await prisma.user.deleteMany({
      where: { id: { in: ids } },
    });
    if (deleted.count !== ids.length) {
      throw new Error("Failed to clean up initial-admin test users.");
    }
  }
}

afterAll(async () => {
  if (!hasTestDatabase) return;
  await cleanup();
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("createInitialAdmin", () => {
  it("creates only one Admin when two initial setup requests race", async () => {
    await ensureSystemRoles();
    expect(await prisma.user.count()).toBe(0);

    const results = await Promise.all([
      createInitialAdmin(
        undefined,
        form("First Admin", firstEmail, "setup-password-12345"),
      ),
      createInitialAdmin(
        undefined,
        form("Second Admin", secondEmail, "setup-password-67890"),
      ),
    ]);

    expect(results.filter((result) => result === undefined)).toHaveLength(1);
    expect(
      results.filter((result) => result !== undefined && "error" in result),
    ).toHaveLength(1);

    const users = await prisma.user.findMany({
      where: { email: { in: [firstEmail, secondEmail] } },
      include: { role: { select: { name: true } } },
    });
    expect(users).toHaveLength(1);
    expect(users[0]?.role.name).toBe("Admin");

    const audits = await prisma.auditLog.findMany({
      where: { action: "CREATE_USER", entityId: users[0]!.id },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]?.meta).toMatchObject({
      bootstrap: true,
      email: users[0]!.email,
    });
    expect(mocks.signIn).toHaveBeenCalledTimes(1);
  });
});
