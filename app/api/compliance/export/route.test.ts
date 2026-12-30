import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  listComplianceMatrix: vi.fn(),
  filterComplianceMatrix: vi.fn(),
  listAssignableLocations: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/db/agreements", () => ({
  listComplianceMatrix: mocks.listComplianceMatrix,
  filterComplianceMatrix: mocks.filterComplianceMatrix,
}));
vi.mock("@/lib/db/locations", () => ({
  listAssignableLocations: mocks.listAssignableLocations,
}));

const { GET } = await import("./route");

const MATRIX = {
  documents: [
    { id: "doc-1", title: "Privacy notice", version: 2 },
    { id: "doc-2", title: "Informed consent", version: 0 },
  ],
  rows: [
    {
      studentId: "stu-1",
      firstName: "Jane",
      lastName: "Doe",
      status: "ACTIVE",
      guardianName: "John Doe",
      locationNames: ["Main Dojo", "Northside"],
      cells: [
        {
          documentId: "doc-1",
          state: "re_sign" as const,
          signedVersion: 1,
          signedAt: new Date("2026-01-02T00:00:00.000Z"),
          signedByName: "John Doe",
          method: "PORTAL",
        },
        {
          documentId: "doc-2",
          state: "unsigned" as const,
          signedVersion: null,
          signedAt: null,
          signedByName: null,
          method: null,
        },
      ],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.listComplianceMatrix.mockResolvedValue(MATRIX);
  mocks.listAssignableLocations.mockResolvedValue([
    { id: "loc-1", name: "Main Dojo" },
    { id: "loc-2", name: "Northside" },
  ]);
  mocks.filterComplianceMatrix.mockReturnValue(MATRIX);
});

describe("GET /api/compliance/export", () => {
  it("requires students:view and surfaces permission failures", async () => {
    const response = await GET(
      new Request("http://localhost/api/compliance/export"),
    );
    expect(response.status).toBe(200);
    expect(mocks.requirePermission).toHaveBeenCalledWith("students:view");

    mocks.requirePermission.mockResolvedValueOnce(
      new Response(null, { status: 403 }),
    );
    const forbidden = await GET(
      new Request("http://localhost/api/compliance/export"),
    );
    expect(forbidden.status).toBe(403);
  });

  it("returns a BOM-prefixed CSV with one row per student × document", async () => {
    const response = await GET(
      new Request("http://localhost/api/compliance/export"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="compliance-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.subarray(0, 3).toString("hex")).toBe("efbbbf");
    const lines = bytes.subarray(3).toString("utf8").split("\r\n");
    expect(lines[0]).toBe(
      "StudentId,FirstName,LastName,Status,GuardianName,Locations,Document,ActiveVersion,CellState,SignedVersion,SignedAt,SignedByName,Method",
    );
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(
      '"stu-1","Jane","Doe","ACTIVE","John Doe","Main Dojo; Northside","Privacy notice","2","Re-sign required","1","2026-01-02","John Doe","PORTAL"',
    );
    expect(lines[2]).toBe(
      '"stu-1","Jane","Doe","ACTIVE","John Doe","Main Dojo; Northside","Informed consent","0","Not signed","","","",""',
    );
  });

  it("validates location/document filters and defaults unknown ids to undefined", async () => {
    await GET(
      new Request(
        "http://localhost/api/compliance/export?q=%20jane%20&status=re_sign&locationId=loc-2&documentId=doc-1",
      ),
    );
    expect(mocks.filterComplianceMatrix).toHaveBeenLastCalledWith(MATRIX, {
      query: "jane",
      locationId: "loc-2",
      documentId: "doc-1",
      status: "re_sign",
    });

    await GET(
      new Request(
        "http://localhost/api/compliance/export?status=bogus&locationId=missing&documentId=missing",
      ),
    );
    expect(mocks.filterComplianceMatrix).toHaveBeenLastCalledWith(MATRIX, {
      query: "",
      locationId: undefined,
      documentId: undefined,
      status: "all",
    });
  });
});
