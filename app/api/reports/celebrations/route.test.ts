import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(async () => undefined),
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
});
