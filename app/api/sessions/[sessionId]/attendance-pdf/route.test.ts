import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getSessionRoster: vi.fn(),
  resolvePdfBrand: vi.fn(),
  getAttendancePdfLabels: vi.fn(),
  renderToBuffer: vi.fn(),
  shapeAttendanceSheet: vi.fn((input: unknown) => input),
  AttendanceSheetPdfDocument: vi.fn(() => null),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/db/attendance", () => ({
  getSessionRoster: mocks.getSessionRoster,
}));
vi.mock("@/lib/pdf/brand", () => ({
  resolvePdfBrand: mocks.resolvePdfBrand,
}));
vi.mock("@/lib/pdf/labels", () => ({
  getAttendancePdfLabels: mocks.getAttendancePdfLabels,
}));
vi.mock("@/lib/pdf/attendance-sheet", () => ({
  shapeAttendanceSheet: mocks.shapeAttendanceSheet,
  AttendanceSheetPdfDocument: mocks.AttendanceSheetPdfDocument,
}));
vi.mock("@react-pdf/renderer", () => ({
  renderToBuffer: mocks.renderToBuffer,
}));

const { GET } = await import("./route");

const ROSTER = {
  session: {
    courseName: "Kids Karate",
    locationName: "Main Dojo",
    trainerName: "Sensei Ada",
    date: new Date("2026-06-15T00:00:00.000Z"),
    startTime: "18:00",
    endTime: "19:00",
    status: "SCHEDULED",
    notes: "Bring sparring gear for the last 15 minutes.",
  },
  roster: [
    { firstName: "Jane", lastName: "Doe", status: "PRESENT" },
    { firstName: "Sam", lastName: "Lee", status: "LATE" },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.getSessionRoster.mockResolvedValue(ROSTER);
  mocks.resolvePdfBrand.mockResolvedValue({ name: "My Dojo" });
  mocks.getAttendancePdfLabels.mockResolvedValue({});
  mocks.renderToBuffer.mockResolvedValue(Buffer.from("%PDF-1.7 test"));
});

describe("GET /api/sessions/[sessionId]/attendance-pdf", () => {
  it("requires attendance:view and returns 404 for a missing session", async () => {
    mocks.getSessionRoster.mockResolvedValueOnce({ session: null, roster: [] });
    const missing = await GET(
      new Request("http://localhost/api/sessions/missing/attendance-pdf"),
      { params: Promise.resolve({ sessionId: "missing" }) },
    );
    expect(missing.status).toBe(404);
    expect(mocks.requirePermission).toHaveBeenCalledWith("attendance:view");
    expect(mocks.renderToBuffer).not.toHaveBeenCalled();
  });

  it("passes session notes and roster entries into the PDF data", async () => {
    const response = await GET(
      new Request(
        "http://localhost/api/sessions/sess-1/attendance-pdf?scope=all",
      ),
      { params: Promise.resolve({ sessionId: "sess-1" }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="attendance-kids-karate-2026-06-15.pdf"',
    );
    expect(mocks.getSessionRoster).toHaveBeenCalledWith("sess-1", {
      includeAll: true,
    });
    expect(mocks.shapeAttendanceSheet).toHaveBeenCalledWith(
      expect.objectContaining({
        courseName: "Kids Karate",
        notes: "Bring sparring gear for the last 15 minutes.",
        entries: [
          { name: "Jane Doe", status: "PRESENT" },
          { name: "Sam Lee", status: "LATE" },
        ],
      }),
    );
    expect(mocks.renderToBuffer).toHaveBeenCalledTimes(1);
  });
});
