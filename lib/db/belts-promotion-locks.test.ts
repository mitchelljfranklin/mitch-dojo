import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const order: string[] = [];
  const tx = {
    $queryRaw: vi.fn(),
    beltRangeEntry: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    studentBelt: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      createMany: vi.fn(),
      create: vi.fn(),
    },
    studentDiscipline: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    course: { findMany: vi.fn() },
    attendance: { count: vi.fn() },
  };
  return {
    order,
    tx,
    transaction: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));

const { recordHistoricalPromotion, recordPromotion } = await import("./belts");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.order.length = 0;
  mocks.transaction.mockImplementation(
    async (callback: (client: typeof mocks.tx) => Promise<unknown>) =>
      callback(mocks.tx),
  );
  mocks.tx.$queryRaw.mockImplementation(
    async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ");
      if (sql.includes("students")) {
        mocks.order.push("lock-student");
      }
      if (sql.includes("disciplines")) {
        mocks.order.push("lock-discipline");
      }
      return [{ id: "row" }];
    },
  );
  mocks.tx.beltRangeEntry.findUnique.mockResolvedValue({
    name: "White",
    colorHex: "#FFFFFF",
    disciplineId: "d1",
    requiredTrainings: 5,
    order: 0,
  });
  mocks.tx.beltRangeEntry.findMany.mockResolvedValue([]);
  mocks.tx.studentBelt.findMany.mockResolvedValue([]);
  mocks.tx.studentBelt.findFirst.mockResolvedValue(null);
  mocks.tx.studentBelt.createMany.mockResolvedValue({ count: 0 });
  mocks.tx.studentBelt.create.mockImplementation(async () => {
    mocks.order.push("create-belt");
    return { id: "belt-1" };
  });
  mocks.tx.studentDiscipline.findUnique.mockResolvedValue(null);
  mocks.tx.studentDiscipline.upsert.mockImplementation(async () => {
    mocks.order.push("upsert-discipline");
    return {};
  });
  mocks.tx.course.findMany.mockResolvedValue([]);
  mocks.tx.attendance.count.mockResolvedValue(0);
});

describe("promotion discipline locks", () => {
  it("acquires the discipline lock before creating student belt rows", async () => {
    await recordPromotion({
      studentId: "s1",
      beltRangeEntryId: "b1",
      awardedAt: new Date("2026-02-01"),
      notes: null,
      awardedById: null,
    });

    const disciplineLock = mocks.order.indexOf("lock-discipline");
    expect(disciplineLock).toBeGreaterThan(-1);
    expect(disciplineLock).toBeLessThan(mocks.order.indexOf("create-belt"));
  });

  it("locks the discipline in the historical promotion transaction before writing", async () => {
    const result = await recordHistoricalPromotion({
      studentId: "s1",
      beltRangeEntryId: "b1",
      awardedAt: new Date("2026-02-01"),
      notes: null,
    });

    expect(result).toBe("created");
    expect(mocks.order).toEqual([
      "lock-discipline",
      "create-belt",
      "upsert-discipline",
    ]);
  });

  it("rejects a historical promotion whose discipline disappeared before the lock", async () => {
    mocks.tx.$queryRaw.mockResolvedValueOnce([]);

    await expect(
      recordHistoricalPromotion({
        studentId: "s1",
        beltRangeEntryId: "b1",
        awardedAt: new Date("2026-02-01"),
        notes: null,
      }),
    ).rejects.toThrow("Discipline not found.");
    expect(mocks.tx.studentBelt.create).not.toHaveBeenCalled();
    expect(mocks.tx.studentDiscipline.upsert).not.toHaveBeenCalled();
  });
});
