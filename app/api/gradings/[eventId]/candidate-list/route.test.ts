import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getGradingEvent: vi.fn(),
  getGradingEventReadiness: vi.fn(),
  resolvePdfBrand: vi.fn(),
  getGradingPdfLabels: vi.fn(),
  renderToBuffer: vi.fn(),
  GradingCandidateListPdfDocument: vi.fn(() => null),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/db/gradings", () => ({
  getGradingEvent: mocks.getGradingEvent,
  getGradingEventReadiness: mocks.getGradingEventReadiness,
}));
vi.mock("@/lib/pdf/brand", () => ({
  resolvePdfBrand: mocks.resolvePdfBrand,
}));
vi.mock("@/lib/pdf/labels", () => ({
  getGradingPdfLabels: mocks.getGradingPdfLabels,
}));
vi.mock("@/lib/pdf/grading", () => ({
  GradingCandidateListPdfDocument: mocks.GradingCandidateListPdfDocument,
}));
vi.mock("@react-pdf/renderer", () => ({
  renderToBuffer: mocks.renderToBuffer,
}));

const { GET } = await import("./route");

const EVENT = {
  id: "event-1",
  name: "E2E Karate grading",
  date: new Date("2026-06-15T00:00:00.000Z"),
  time: "10:00",
  discipline: { id: "disc-1", name: "Karate" },
  location: { name: "Main Dojo" },
  students: [
    {
      student: { id: "stu-1", firstName: "Jane", lastName: "Doe" },
      targetBeltRangeEntry: { name: "Yellow" },
      outcome: "PENDING",
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.getGradingEvent.mockResolvedValue(EVENT);
  mocks.getGradingEventReadiness.mockResolvedValue(
    new Map([["stu-1", { currentBeltName: "White" }]]),
  );
  mocks.resolvePdfBrand.mockResolvedValue({ name: "My Dojo" });
  mocks.getGradingPdfLabels.mockResolvedValue({});
  mocks.renderToBuffer.mockResolvedValue(Buffer.from("%PDF-1.7 test"));
});

describe("GET /api/gradings/[eventId]/candidate-list", () => {
  it("requires belts:view and surfaces permission failures", async () => {
    const response = await GET(
      new Request("http://localhost/api/gradings/event-1/candidate-list"),
      { params: Promise.resolve({ eventId: "event-1" }) },
    );
    expect(response.status).toBe(200);
    expect(mocks.requirePermission).toHaveBeenCalledWith("belts:view");

    mocks.requirePermission.mockResolvedValueOnce(
      new Response(null, { status: 403 }),
    );
    const forbidden = await GET(
      new Request("http://localhost/api/gradings/event-1/candidate-list"),
      { params: Promise.resolve({ eventId: "event-1" }) },
    );
    expect(forbidden.status).toBe(403);
  });

  it("returns 404 for a missing event", async () => {
    mocks.getGradingEvent.mockResolvedValueOnce(null);
    const response = await GET(
      new Request("http://localhost/api/gradings/missing/candidate-list"),
      { params: Promise.resolve({ eventId: "missing" }) },
    );
    expect(response.status).toBe(404);
    expect(mocks.renderToBuffer).not.toHaveBeenCalled();
  });

  it("renders a PDF attachment with event, readiness and candidate data", async () => {
    const response = await GET(
      new Request("http://localhost/api/gradings/event-1/candidate-list"),
      { params: Promise.resolve({ eventId: "event-1" }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="grading-candidates-e2e-karate-grading-2026-06-15.pdf"',
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.subarray(0, 4).toString("latin1")).toBe("%PDF");

    expect(mocks.renderToBuffer).toHaveBeenCalledTimes(1);
    const element = mocks.renderToBuffer.mock.calls[0]![0] as {
      props: {
        data: {
          eventName: string;
          disciplineName: string;
          time: string;
          entries: Array<{
            name: string;
            currentBeltName: string | null;
            targetBeltName: string | null;
            outcome: string;
          }>;
        };
      };
    };
    expect(element.props.data.eventName).toBe("E2E Karate grading");
    expect(element.props.data.disciplineName).toBe("Karate");
    expect(element.props.data.time).toBe("10:00");
    expect(element.props.data.entries).toEqual([
      {
        name: "Jane Doe",
        currentBeltName: "White",
        targetBeltName: "Yellow",
        outcome: "PENDING",
      },
    ]);
  });
});
