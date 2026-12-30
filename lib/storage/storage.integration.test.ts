import { afterAll, describe, expect, it } from "vitest";

import { storage } from "@/lib/storage";

// Integration suites require a configured test database (settings read via
// lib/prisma). Run them with TEST_DATABASE_URL set (see README → Testing);
// a bare `npm run test` without a database skips them.
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);

const testKey = "test/vitest-storage-roundtrip.txt";

afterAll(async () => {
  if (!hasTestDatabase) return;
  await storage.delete(testKey).catch(() => undefined);
});

describe.skipIf(!hasTestDatabase)("disk storage", () => {
  it("saves, reads, and deletes a file", async () => {
    await storage.save(testKey, Buffer.from("evidence round trip", "utf8"));

    const read = await storage.read(testKey);
    expect(read.toString("utf8")).toBe("evidence round trip");

    await storage.delete(testKey);
    await expect(storage.read(testKey)).rejects.toThrow();
  });

  it("rejects path-traversal keys", async () => {
    await expect(
      storage.save("../escape.txt", Buffer.from("x", "utf8")),
    ).rejects.toThrow();
  });

  it("lists stored files and reflects deletions", async () => {
    const listKey = "test/vitest-list-file.txt";
    await storage.save(listKey, Buffer.from("listed", "utf8"));

    const listed = await storage.list();
    const match = listed.find((file) => file.key === listKey);
    expect(match).toBeDefined();
    expect(match?.modifiedAt).toBeInstanceOf(Date);

    await storage.delete(listKey);
    const afterDelete = await storage.list();
    expect(afterDelete.some((file) => file.key === listKey)).toBe(false);
  });
});
