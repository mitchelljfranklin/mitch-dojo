import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getStudent: vi.fn(),
  getStudentBeltHistory: vi.fn(),
  invoiceFindMany: vi.fn(),
  attendanceCount: vi.fn(),
  getMembershipsSettings: vi.fn(),
  resolvePdfBrand: vi.fn(),
  loadPdfImageDataUrl: vi.fn(),
  getReportCardPdfLabels: vi.fn(),
  shapeReportCard: vi.fn((input: Record<string, unknown>) => ({
    ...input,
    currentByDiscipline: [],
  })),
  reportCardDocument: vi.fn(() => null),
  renderToBuffer: vi.fn(async () => Buffer.from("%PDF-1.4")),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/db/students", () => ({ getStudent: mocks.getStudent }));
vi.mock("@/lib/db/belts", () => ({
  getStudentBeltHistory: mocks.getStudentBeltHistory,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    invoice: { findMany: mocks.invoiceFindMany },
    attendance: { count: mocks.attendanceCount },
  },
}));
vi.mock("@/lib/settings", () => ({
  getMembershipsSettings: mocks.getMembershipsSettings,
}));
vi.mock("@/lib/pdf/brand", () => ({
  resolvePdfBrand: mocks.resolvePdfBrand,
}));
vi.mock("@/lib/pdf/image-data-url", () => ({
  loadPdfImageDataUrl: mocks.loadPdfImageDataUrl,
}));
vi.mock("@/lib/pdf/labels", () => ({
  getReportCardPdfLabels: mocks.getReportCardPdfLabels,
}));
vi.mock("@/lib/pdf/report-card", () => ({
  shapeReportCard: mocks.shapeReportCard,
  ReportCardPdfDocument: mocks.reportCardDocument,
}));
vi.mock("@/lib/db/memberships", () => ({
  computeInvoiceFinancials: (invoice: {
    items: { quantity: number; unitPriceCents: number }[];
    payments: { amountCents: number }[];
  }) => ({
    balanceCents:
      invoice.items.reduce(
        (sum, item) => sum + item.quantity * item.unitPriceCents,
        0,
      ) -
      invoice.payments.reduce((sum, payment) => sum + payment.amountCents, 0),
  }),
}));
vi.mock("@react-pdf/renderer", () => ({
  renderToBuffer: mocks.renderToBuffer,
}));

const { GET } = await import("./route");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({
    id: "staff-1",
    permissions: ["students:view"],
  });
  mocks.getStudent.mockResolvedValue({
    id: "student-1",
    firstName: "Ada",
    lastName: "Lovelace",
    photoKey: null,
  });
  mocks.getStudentBeltHistory.mockResolvedValue([]);
  mocks.attendanceCount.mockResolvedValue(0);
  mocks.invoiceFindMany.mockResolvedValue([
    {
      items: [{ quantity: 1, unitPriceCents: 12_345 }],
      payments: [],
    },
  ]);
  mocks.getMembershipsSettings.mockResolvedValue({ currency: "USD" });
  mocks.resolvePdfBrand.mockResolvedValue({
    orgName: "Test Dojo",
    logoDataUrl: null,
    accentHex: "#18181b",
  });
  mocks.loadPdfImageDataUrl.mockResolvedValue(null);
  mocks.getReportCardPdfLabels.mockResolvedValue({});
});

function request() {
  return GET(
    new Request("http://localhost/api/students/student-1/report-card"),
    {
      params: Promise.resolve({ studentId: "student-1" }),
    },
  );
}

describe("student report card PDF permissions", () => {
  it("omits invoice queries and balance when the viewer lacks memberships:view", async () => {
    const response = await request();

    expect(response.status).toBe(200);
    expect(mocks.invoiceFindMany).not.toHaveBeenCalled();
    expect(mocks.getMembershipsSettings).not.toHaveBeenCalled();
    expect(mocks.shapeReportCard).toHaveBeenCalledWith(
      expect.objectContaining({ balanceCents: null }),
    );
  });

  it("includes open-invoice balance when the viewer has memberships:view", async () => {
    mocks.requirePermission.mockResolvedValue({
      id: "staff-1",
      permissions: ["students:view", "memberships:view"],
    });

    const response = await request();

    expect(response.status).toBe(200);
    expect(mocks.invoiceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { studentId: "student-1", status: "OPEN" },
      }),
    );
    expect(mocks.shapeReportCard).toHaveBeenCalledWith(
      expect.objectContaining({ balanceCents: 12_345 }),
    );
  });

  it("loads and converts a WebP student photo for the PDF", async () => {
    mocks.getStudent.mockResolvedValue({
      id: "student-1",
      firstName: "Ada",
      lastName: "Lovelace",
      photoKey: "student-photo.webp",
    });
    mocks.loadPdfImageDataUrl.mockResolvedValue("data:image/png;base64,AAAA");

    const response = await request();

    expect(response.status).toBe(200);
    expect(mocks.loadPdfImageDataUrl).toHaveBeenCalledWith(
      "student-photo.webp",
    );
    expect(mocks.shapeReportCard).toHaveBeenCalledWith(
      expect.objectContaining({ photoDataUrl: "data:image/png;base64,AAAA" }),
    );
  });
});
