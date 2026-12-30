import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(async () => undefined),
  getRevenueReport: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));

vi.mock("@/lib/db/reports", () => ({
  getRevenueReport: mocks.getRevenueReport,
}));

import { GET } from "@/app/api/reports/revenue/route";

describe("revenue CSV export", () => {
  beforeEach(() => {
    mocks.getRevenueReport.mockReset();
    mocks.getRevenueReport.mockResolvedValue({
      months: 3,
      byPlan: [
        {
          planId: "plan-1",
          planName: "Monthly",
          collectedCents: 10000,
          payments: 2,
        },
      ],
      totalCollectedCents: 10000,
      outstandingCents: 4500,
      outstandingInvoices: 3,
      recurring: {
        monthlyCents: 5000,
        activeEnrollments: 2,
        byPlan: [
          {
            planId: "plan-1",
            planName: "Monthly",
            billingPeriod: "MONTHLY",
            activeEnrollments: 2,
            monthlyCents: 5000,
          },
        ],
      },
    });
  });

  it("includes the outstanding row with and without a location filter", async () => {
    for (const url of [
      "http://localhost/api/reports/revenue?months=3",
      "http://localhost/api/reports/revenue?months=3&location=loc-1",
    ]) {
      const response = await GET(new Request(url));
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const text = await response.text();
      const lines = text.replace(/^\uFEFF/, "").split("\r\n");
      expect(lines).toContain(
        '"Outstanding","Open balance","","3","4500","",""',
      );
    }
    expect(mocks.getRevenueReport).toHaveBeenNthCalledWith(
      2,
      3,
      expect.any(Date),
      "loc-1",
    );
  });
});
