import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  agreementDocumentFindMany: vi.fn(),
  studentAgreementFindMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    agreementDocument: { findMany: mocks.agreementDocumentFindMany },
    studentAgreement: { findMany: mocks.studentAgreementFindMany },
  },
}));

const { hasOutstandingAgreements } = await import("./agreements");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.agreementDocumentFindMany.mockResolvedValue([
    { id: "doc-1", version: 2 },
    { id: "doc-2", version: 1 },
  ]);
  mocks.studentAgreementFindMany.mockResolvedValue([]);
});

describe("hasOutstandingAgreements", () => {
  it("checks only enabled document versions and this student's signatures", async () => {
    mocks.studentAgreementFindMany.mockResolvedValue([
      { documentId: "doc-1", version: 2 },
      { documentId: "doc-2", version: 1 },
    ]);

    expect(await hasOutstandingAgreements("student-1")).toBe(false);
    expect(mocks.agreementDocumentFindMany).toHaveBeenCalledWith({
      where: { enabled: true },
      select: { id: true, version: true },
    });
    expect(mocks.studentAgreementFindMany).toHaveBeenCalledWith({
      where: {
        studentId: "student-1",
        documentId: { in: ["doc-1", "doc-2"] },
      },
      select: { documentId: true, version: true },
    });
  });

  it("flags missing or stale-version signatures without loading other students", async () => {
    mocks.studentAgreementFindMany.mockResolvedValue([
      { documentId: "doc-1", version: 1 },
    ]);
    expect(await hasOutstandingAgreements("student-1")).toBe(true);
  });

  it("returns false when no agreements are enabled", async () => {
    mocks.agreementDocumentFindMany.mockResolvedValue([]);
    expect(await hasOutstandingAgreements("student-1")).toBe(false);
    expect(mocks.studentAgreementFindMany).not.toHaveBeenCalled();
  });
});
