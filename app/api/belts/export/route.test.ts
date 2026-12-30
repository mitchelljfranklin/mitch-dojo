import { beforeEach, describe, expect, it, vi } from "vitest";

import { csvEscape } from "@/lib/utils";

const mocks = vi.hoisted(() => ({
  studentBeltFindMany: vi.fn(),
  requirePermission: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { studentBelt: { findMany: mocks.studentBeltFindMany } },
}));

const { GET } = await import("./route");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.studentBeltFindMany.mockResolvedValue([]);
});

describe("GET /api/belts/export", () => {
  it("requires belts:view and exports escaped belt history rows", async () => {
    mocks.studentBeltFindMany.mockResolvedValue([
      {
        beltName: "Yellow",
        awardedAt: new Date("2026-06-01T00:00:00.000Z"),
        notes: '=SUM(1,2), "grading"',
        student: {
          firstName: "Ada",
          lastName: "Lovelace",
          email: "ada@example.test",
        },
        beltRangeEntry: { discipline: { name: "Karate" } },
      },
      {
        beltName: "White",
        awardedAt: new Date("2026-01-15T00:00:00.000Z"),
        notes: null,
        student: {
          firstName: "Sam",
          lastName: "Carter",
          email: null,
        },
        beltRangeEntry: null,
      },
    ]);

    const response = await GET();
    const raw = Buffer.from(await response.arrayBuffer());

    expect(mocks.requirePermission).toHaveBeenCalledWith("belts:view");
    expect(mocks.studentBeltFindMany.mock.calls[0]![0].orderBy).toContainEqual({
      id: "asc",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("Content-Disposition")).toContain(
      'filename="belt-history-',
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect([...raw.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const lines = raw
      .toString("utf8")
      .replace(/^\uFEFF/, "")
      .split("\r\n");
    expect(lines[0]).toBe(
      "Email,FirstName,LastName,Discipline,Belt,AwardedAt,Notes",
    );
    expect(lines[1]).toBe(
      [
        "ada@example.test",
        "Ada",
        "Lovelace",
        "Karate",
        "Yellow",
        "2026-06-01",
        '=SUM(1,2), "grading"',
      ]
        .map(csvEscape)
        .join(","),
    );
    expect(lines[1]).toContain(`"'=SUM(1,2), ""grading"""`);
    expect(lines[2]).toBe(
      ["", "Sam", "Carter", "", "White", "2026-01-15", ""]
        .map(csvEscape)
        .join(","),
    );
  });
});
