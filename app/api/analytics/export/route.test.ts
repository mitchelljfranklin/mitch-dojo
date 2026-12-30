import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(async () => undefined),
  listAssignableLocations: vi.fn(),
  getAnalyticsOverview: vi.fn(),
  getAttendanceTrend: vi.fn(),
  getRevenueTrend: vi.fn(),
  getAtRiskStudents: vi.fn(),
  getMembersPerLocation: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/db/locations", () => ({
  listAssignableLocations: mocks.listAssignableLocations,
}));
vi.mock("@/lib/db/analytics", () => ({
  getAnalyticsOverview: mocks.getAnalyticsOverview,
  getAttendanceTrend: mocks.getAttendanceTrend,
  getRevenueTrend: mocks.getRevenueTrend,
  getAtRiskStudents: mocks.getAtRiskStudents,
  getMembersPerLocation: mocks.getMembersPerLocation,
}));

import { GET } from "@/app/api/analytics/export/route";

describe("analytics CSV export location validation", () => {
  beforeEach(() => {
    mocks.listAssignableLocations.mockResolvedValue([
      { id: "loc-1", name: "North" },
      { id: "loc-2", name: "South" },
    ]);
    mocks.getAnalyticsOverview.mockResolvedValue({
      activeStudents: 4,
      newActiveInRange: 1,
      trialStudents: 1,
      openTrialsNeedingFollowUp: 1,
      activeEnrollments: 2,
      collectedInRangeCents: 5000,
      paymentsInRange: 2,
    });
    mocks.getAttendanceTrend.mockResolvedValue([]);
    mocks.getRevenueTrend.mockResolvedValue([]);
    mocks.getAtRiskStudents.mockResolvedValue([]);
    mocks.getMembersPerLocation.mockResolvedValue([]);
  });

  it("passes valid locations and falls back to all locations for unknown ids", async () => {
    const valid = await GET(
      new Request(
        "http://localhost/api/analytics/export?range=30d&location=loc-2",
      ),
    );
    expect(valid.status).toBe(200);
    expect(valid.headers.get("cache-control")).toBe("no-store");
    expect(mocks.getAnalyticsOverview).toHaveBeenLastCalledWith(
      expect.any(Date),
      "loc-2",
      30,
    );

    const invalid = await GET(
      new Request(
        "http://localhost/api/analytics/export?range=30d&location=missing",
      ),
    );
    expect(invalid.status).toBe(200);
    expect(mocks.getAnalyticsOverview).toHaveBeenLastCalledWith(
      expect.any(Date),
      undefined,
      30,
    );
  });
});
