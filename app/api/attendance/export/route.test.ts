import { beforeEach, describe, expect, it, vi } from "vitest";

import { csvEscape } from "@/lib/utils";

const mocks = vi.hoisted(() => ({
  attendanceFindMany: vi.fn(),
  requirePermission: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { attendance: { findMany: mocks.attendanceFindMany } },
}));

const { GET } = await import("./route");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.attendanceFindMany.mockResolvedValue([]);
});

describe("GET /api/attendance/export", () => {
  it("requires attendance:view and exports escaped import-compatible rows", async () => {
    mocks.attendanceFindMany.mockResolvedValue([
      {
        status: "PRESENT",
        session: {
          date: new Date("2026-12-27T00:00:00.000Z"),
          course: { name: '=Karate, "Kids"' },
        },
        student: {
          firstName: "Ada",
          lastName: "Lovelace",
          email: "ada@example.test",
        },
      },
    ]);

    const response = await GET();
    const raw = Buffer.from(await response.arrayBuffer());

    expect(mocks.requirePermission).toHaveBeenCalledWith("attendance:view");
    expect(mocks.attendanceFindMany.mock.calls[0]![0].orderBy).toContainEqual({
      id: "asc",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("Content-Disposition")).toContain(
      'filename="attendance-',
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect([...raw.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const lines = raw
      .toString("utf8")
      .replace(/^\uFEFF/, "")
      .split("\r\n");
    expect(lines[0]).toBe("Date,Course,Email,FirstName,LastName,Status");
    expect(lines[1]).toBe(
      [
        "2026-12-27",
        '=Karate, "Kids"',
        "ada@example.test",
        "Ada",
        "Lovelace",
        "PRESENT",
      ]
        .map(csvEscape)
        .join(","),
    );
    expect(lines[1]).toContain(`"'=Karate, ""Kids"""`);
  });
});
