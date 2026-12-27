import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  exportStudents: vi.fn(),
  requirePermission: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/lib/db/students", () => ({
  exportStudents: mocks.exportStudents,
}));

const { GET, parseExportIds } = await import("./route");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.exportStudents.mockResolvedValue([]);
});

describe("parseExportIds", () => {
  it("distinguishes an absent ids parameter from a present invalid one", () => {
    expect(parseExportIds(new URLSearchParams())).toEqual({
      provided: false,
      ids: [],
    });
    expect(parseExportIds(new URLSearchParams("ids="))).toEqual({
      provided: true,
      ids: [],
    });
    expect(parseExportIds(new URLSearchParams("ids=%20,%20"))).toEqual({
      provided: true,
      ids: [],
    });
    expect(parseExportIds(new URLSearchParams("ids=a,b&ids[]=b,c"))).toEqual({
      provided: true,
      ids: ["a", "b", "c"],
    });
  });

  it("caps the number of ids and drops overlong ids", () => {
    const ids = Array.from({ length: 510 }, (_, index) => `id-${index}`);
    ids.push("x".repeat(65));
    const parsed = parseExportIds(new URLSearchParams(`ids=${ids.join(",")}`));
    expect(parsed.provided).toBe(true);
    expect(parsed.ids).toHaveLength(500);
    expect(parsed.ids).not.toContain("x".repeat(65));
  });
});

describe("GET /api/students/export", () => {
  it("exports all students only when ids is absent", async () => {
    const response = await GET(
      new Request("http://localhost/api/students/export"),
    );
    expect(response.status).toBe(200);
    expect(mocks.exportStudents).toHaveBeenCalledWith({
      filters: expect.objectContaining({ query: undefined }),
    });
    const options = mocks.exportStudents.mock.calls[0]![0] as Record<
      string,
      unknown
    >;
    expect("ids" in options).toBe(false);
  });

  it("returns 400 for present-but-invalid ids and never exports all", async () => {
    for (const query of [
      "ids=",
      "ids=%20",
      "ids%5B%5D=",
      `ids=${"x".repeat(65)}`,
    ]) {
      const response = await GET(
        new Request(`http://localhost/api/students/export?${query}`),
      );
      expect(response.status).toBe(400);
    }
    expect(mocks.exportStudents).not.toHaveBeenCalled();
  });

  it("exports only the requested ids and caps the search query", async () => {
    const longQuery = "q".repeat(150);
    const response = await GET(
      new Request(
        `http://localhost/api/students/export?ids=s1,s2&query=${longQuery}`,
      ),
    );
    expect(response.status).toBe(200);
    const options = mocks.exportStudents.mock.calls[0]![0] as {
      ids: string[];
      filters: { query: string };
    };
    expect(options.ids).toEqual(["s1", "s2"]);
    expect(options.filters.query).toHaveLength(100);
  });
});
