import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  studentCount: vi.fn(),
  enrollmentCount: vi.fn(),
  paymentFindMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    student: { count: mocks.studentCount },
    enrollment: { count: mocks.enrollmentCount },
    payment: { findMany: mocks.paymentFindMany },
  },
}));

const { getAnalyticsOverview, getRevenueTrend } = await import("./analytics");

async function withTimezone(timezone: string, run: () => Promise<void>) {
  const previous = process.env.TZ;
  process.env.TZ = timezone;
  try {
    await run();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.studentCount.mockResolvedValue(0);
  mocks.enrollmentCount.mockResolvedValue(0);
  mocks.paymentFindMany.mockResolvedValue([]);
});

describe("analytics date ranges", () => {
  it("uses local-midnight boundaries for joinedAt and paidAt", async () => {
    await withTimezone("Asia/Tokyo", async () => {
      const now = new Date(2026, 9, 15, 1, 0);
      const days = 30;
      const joinedRangeEnd = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      const joinedRangeStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1 - days,
      );
      const joinedPreviousStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1 - days * 2,
      );
      const paidRangeEnd = new Date(
        Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1),
      );
      const paidRangeStart = new Date(
        Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1 - days),
      );
      const paidPreviousStart = new Date(
        Date.UTC(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + 1 - days * 2,
        ),
      );

      await getAnalyticsOverview(now, undefined, days);

      expect(joinedRangeStart.getHours()).toBe(0);
      expect(paidRangeStart.getUTCHours()).toBe(0);
      const studentWheres = mocks.studentCount.mock.calls.map(
        (call) => (call[0] as { where: Record<string, unknown> }).where,
      );
      expect(studentWheres).toContainEqual(
        expect.objectContaining({
          status: "ACTIVE",
          joinedAt: { gte: joinedRangeStart, lt: joinedRangeEnd },
        }),
      );
      expect(studentWheres).toContainEqual(
        expect.objectContaining({
          status: "ACTIVE",
          joinedAt: { gte: joinedPreviousStart, lt: joinedRangeStart },
        }),
      );
      const paymentWheres = mocks.paymentFindMany.mock.calls.map(
        (call) => (call[0] as { where: { paidAt: unknown } }).where.paidAt,
      );
      expect(paymentWheres).toContainEqual({
        gte: paidRangeStart,
        lt: paidRangeEnd,
      });
      expect(paymentWheres).toContainEqual({
        gte: paidPreviousStart,
        lt: paidRangeStart,
      });
    });
  });

  it("keeps date-only paidAt keys in their UTC calendar month", async () => {
    await withTimezone("America/New_York", async () => {
      mocks.paymentFindMany.mockResolvedValueOnce([
        { amountCents: 1000, paidAt: new Date(Date.UTC(2026, 11, 1)) },
      ]);
      const now = new Date(2026, 11, 15, 1, 0);
      const buckets = await getRevenueTrend(2, undefined, now);
      expect(buckets.map((bucket) => bucket.month)).toEqual([
        "2026-11",
        "2026-12",
      ]);
      expect(buckets[1]).toEqual({
        month: "2026-12",
        collectedCents: 1000,
        payments: 1,
      });
      const call = mocks.paymentFindMany.mock.calls.at(-1) as [
        { where: { paidAt: { gte: Date; lt: Date } } },
      ];
      expect(call[0].where.paidAt).toEqual({
        gte: new Date(Date.UTC(2026, 10, 1)),
        lt: new Date(Date.UTC(2026, 11 + 1, 1)),
      });
    });
  });
});
