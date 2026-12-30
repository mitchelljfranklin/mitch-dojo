import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  exportIncidents: vi.fn(),
  listIncidentLocations: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/db/incidents", () => ({
  exportIncidents: mocks.exportIncidents,
  listIncidentLocations: mocks.listIncidentLocations,
}));

const { GET } = await import("./route");

const INCIDENTS = [
  {
    id: "inc-1",
    occurredAt: new Date("2026-05-10T14:30:00.000Z"),
    title: "Sprained ankle",
    studentName: "Jane Doe",
    locationName: "Main Dojo",
    severity: "MODERATE",
    status: "CLOSED",
    medicalAttentionRequired: true,
    reportedByName: "Coach Ada",
    description: "Landed awkwardly, ice applied",
    injuryDescription: "Left ankle",
    treatmentGiven: "Ice",
    actionsTaken: "Parent called",
    closedAt: new Date("2026-05-11T09:00:00.000Z"),
    closingNote: "Followed up; recovered",
    createdAt: new Date("2026-05-10T15:00:00.000Z"),
  },
  {
    id: "inc-2",
    occurredAt: new Date("2026-05-12T00:00:00.000Z"),
    title: 'Mat "edge" scrape',
    studentName: null,
    locationName: null,
    severity: "MINOR",
    status: "OPEN",
    medicalAttentionRequired: false,
    reportedByName: null,
    description: "Minor scrape",
    injuryDescription: null,
    treatmentGiven: null,
    actionsTaken: null,
    closedAt: null,
    closingNote: null,
    createdAt: new Date("2026-05-12T10:00:00.000Z"),
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.listIncidentLocations.mockResolvedValue([
    { id: "loc-1", name: "Main Dojo" },
  ]);
  mocks.exportIncidents.mockResolvedValue(INCIDENTS);
});

describe("GET /api/incidents/export", () => {
  it("requires incidents:view and surfaces permission failures", async () => {
    const response = await GET(
      new Request("http://localhost/api/incidents/export"),
    );
    expect(response.status).toBe(200);
    expect(mocks.requirePermission).toHaveBeenCalledWith("incidents:view");

    mocks.requirePermission.mockResolvedValueOnce(
      new Response(null, { status: 403 }),
    );
    const forbidden = await GET(
      new Request("http://localhost/api/incidents/export"),
    );
    expect(forbidden.status).toBe(403);
  });

  it("exports incidents as CSV including occurred time, closing note and escaping", async () => {
    const response = await GET(
      new Request("http://localhost/api/incidents/export"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="incidents-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.subarray(0, 3).toString("hex")).toBe("efbbbf");
    const lines = bytes.subarray(3).toString("utf8").split("\r\n");
    expect(lines[0]).toBe(
      "Id,OccurredDate,OccurredTime,Title,Student,Location,Severity,Status,MedicalAttentionRequired,ReportedBy,Description,InjuryDescription,TreatmentGiven,ActionsTaken,ClosedAt,ClosingNote,CreatedAt",
    );
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(
      '"inc-1","2026-05-10","14:30","Sprained ankle","Jane Doe","Main Dojo","MODERATE","CLOSED","Yes","Coach Ada","Landed awkwardly, ice applied","Left ankle","Ice","Parent called","2026-05-11T09:00:00.000Z","Followed up; recovered","2026-05-10T15:00:00.000Z"',
    );
    // Date-only incidents export a blank time; quotes are escaped and quoted.
    expect(lines[2]).toBe(
      '"inc-2","2026-05-12","","Mat ""edge"" scrape","","","MINOR","OPEN","No","","Minor scrape","","","","","","2026-05-12T10:00:00.000Z"',
    );
  });

  it("parses filters and ignores unknown location/status/severity values", async () => {
    await GET(
      new Request(
        "http://localhost/api/incidents/export?q=%20ankle%20&status=CLOSED&severity=SERIOUS&locationId=loc-1",
      ),
    );
    expect(mocks.exportIncidents).toHaveBeenLastCalledWith({
      status: "CLOSED",
      severity: "SERIOUS",
      locationId: "loc-1",
      query: "ankle",
    });

    await GET(
      new Request(
        "http://localhost/api/incidents/export?status=bad&severity=bad&locationId=missing",
      ),
    );
    expect(mocks.exportIncidents).toHaveBeenLastCalledWith({
      status: undefined,
      severity: undefined,
      locationId: undefined,
      query: undefined,
    });
  });
});
