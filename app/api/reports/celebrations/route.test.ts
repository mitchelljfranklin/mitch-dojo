import { beforeEach, describe, expect, it, vi } from "vitest";

import { PERMISSIONS } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(async () => ({
    permissions: [PERMISSIONS.ANALYTICS_VIEW, PERMISSIONS.STUDENTS_VIEW],
  })),
  getCelebrations: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/db/reports", () => ({
  getCelebrations: mocks.getCelebrations,
}));

import { GET } from "@/app/api/reports/celebrations/route";

describe("celebrations CSV export", () => {
  beforeEach(() => {
    mocks.getCelebrations.mockReset();
    mocks.getCelebrations.mockResolvedValue({
      birthdays: [
        {
          studentId: "s1",
          name: "Ada Kid",
          day: 15,
          years: 10,
          guardianName: "Pat",
          guardianEmail: "pat@example.test",
          guardianPhone: "555",
          studentEmail: null,
          locationNames: ["North", "South"],
          wishSent: false,
        },
      ],
      anniversaries: [],
    });
  });

  it("writes birthday and anniversary rows with the location filter", async () => {
    const birthday = await GET(
      new Request(
        "http://localhost/api/reports/celebrations?variant=birthdays&location=loc-1",
      ),
    );
    expect(birthday.headers.get("cache-control")).toBe("no-store");
    const lines = (await birthday.text()).replace(/^\uFEFF/, "").split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"Ada Kid","15","10","Pat"');
    expect(lines[1]).toContain('"North; South"');
    expect(mocks.getCelebrations).toHaveBeenLastCalledWith(
      expect.any(Date),
      "loc-1",
    );

    const anniversaries = await GET(
      new Request(
        "http://localhost/api/reports/celebrations?variant=anniversaries",
      ),
    );
    expect(anniversaries.headers.get("cache-control")).toBe("no-store");
    const anniversaryLines = (await anniversaries.text())
      .replace(/^\uFEFF/, "")
      .split("\r\n");
    expect(anniversaryLines).toHaveLength(1);
  });

  it("exports both lists on demand for the header celebration export", async () => {
    mocks.getCelebrations.mockResolvedValueOnce({
      birthdays: [
        {
          studentId: "s1",
          name: "Ada Kid",
          day: 15,
          years: 10,
          guardianName: "Pat",
          guardianEmail: "pat@example.test",
          guardianPhone: "555",
          studentEmail: null,
          locationNames: ["North"],
          wishSent: false,
        },
      ],
      anniversaries: [
        {
          studentId: "s2",
          name: "Ben Member",
          day: 3,
          years: 4,
          guardianName: null,
          guardianEmail: null,
          guardianPhone: null,
          studentEmail: "ben@example.test",
          locationNames: ["South"],
          wishSent: false,
        },
      ],
    });
    const response = await GET(
      new Request(
        "http://localhost/api/reports/celebrations?variant=all&location=loc-2",
      ),
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toContain(
      'filename="celebrations-',
    );
    const lines = (await response.text()).replace(/^\uFEFF/, "").split("\r\n");
    expect(lines[0]).toBe(
      "Student,Type,Day,Years,Guardian,GuardianEmail,GuardianPhone,Locations",
    );
    expect(lines[1]).toContain('"Ada Kid","Birthday","15","10","Pat"');
    expect(lines[2]).toContain('"Ben Member","Anniversary","3","4"');
    expect(mocks.getCelebrations).toHaveBeenLastCalledWith(
      expect.any(Date),
      "loc-2",
    );
  });

  it("omits guardian contact columns without students:view", async () => {
    mocks.requirePermission.mockResolvedValueOnce({
      permissions: [PERMISSIONS.ANALYTICS_VIEW],
    });
    const response = await GET(
      new Request(
        "http://localhost/api/reports/celebrations?variant=birthdays",
      ),
    );
    const lines = (await response.text()).replace(/^\uFEFF/, "").split("\r\n");

    expect(lines[0]).toBe("Student,Day,Years,Locations");
    expect(lines[1]).toContain('"Ada Kid","15","10","North; South"');
    expect(lines[1]).not.toContain("pat@example.test");
    expect(lines[1]).not.toContain("555");
  });
});
