import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(async () => undefined),
  getAttendanceRates: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/db/reports", () => ({
  getAttendanceRates: mocks.getAttendanceRates,
}));

import { GET } from "@/app/api/reports/attendance-rates/route";

describe("attendance rates CSV export", () => {
  beforeEach(() => {
    mocks.getAttendanceRates.mockReset();
    mocks.getAttendanceRates.mockResolvedValue({
      rows: [
        {
          studentId: "s1",
          name: "Ada Kid",
          attended: 4,
          eligible: 5,
          ratePercent: 80,
        },
        {
          studentId: "s2",
          name: "No Sessions",
          attended: 0,
          eligible: 0,
          ratePercent: null,
        },
      ],
      averageRatePercent: 80,
      periodDays: 30,
    });
  });

  it("writes header and one row per student with the location filter", async () => {
    const response = await GET(
      new Request(
        "http://localhost/api/reports/attendance-rates?days=90&location=loc-1",
      ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const lines = (await response.text()).replace(/^\uFEFF/, "").split("\r\n");
    expect(lines[0]).toBe("Student,Attended,Eligible,RatePercent");
    expect(lines).toContain('"Ada Kid","4","5","80"');
    expect(lines).toContain('"No Sessions","0","0",""');
    expect(mocks.getAttendanceRates).toHaveBeenCalledWith(90, "loc-1");
  });
});
