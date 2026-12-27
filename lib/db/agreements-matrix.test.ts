import { describe, expect, it } from "vitest";

import {
  agreementReminderDedupKey,
  filterComplianceMatrix,
  type ComplianceMatrix,
  type ComplianceMatrixRow,
} from "./agreements";

function makeMatrix(): ComplianceMatrix {
  const documents = [
    { id: "doc-1", title: "Privacy", version: 1 },
    { id: "doc-2", title: "Safety", version: 2 },
  ];
  const row = (
    studentId: string,
    cells: ComplianceMatrixRow["cells"],
    overrides: Partial<ComplianceMatrixRow> = {},
  ): ComplianceMatrixRow => {
    const signedCount = cells.filter((cell) => cell.state === "signed").length;
    return {
      studentId,
      firstName: "Test",
      lastName: studentId,
      email: `${studentId}@example.test`,
      guardianEmail: null,
      guardianName: null,
      status: "ACTIVE",
      dateOfBirth: null,
      locationIds: ["loc-1"],
      locationNames: ["Main Dojo"],
      primaryLocationName: "Main Dojo",
      cells,
      signedCount,
      total: cells.length,
      reSignCount: cells.filter((cell) => cell.state === "re_sign").length,
      unsignedCount: cells.filter((cell) => cell.state === "unsigned").length,
      fullyCompliant: signedCount === cells.length,
      ...overrides,
    };
  };
  const signed = (documentId: string, version: number) => ({
    documentId,
    state: "signed" as const,
    activeVersion: version,
    signedVersion: version,
    signedAt: new Date("2026-01-01T12:00:00Z"),
    signedByName: "Parent",
    method: "PORTAL" as const,
  });
  const unsigned = (documentId: string, version: number) => ({
    documentId,
    state: "unsigned" as const,
    activeVersion: version,
    signedVersion: null,
    signedAt: null,
    signedByName: null,
    method: null,
  });
  const rows = [
    row("compliant", [signed("doc-1", 1), signed("doc-2", 2)], {
      locationIds: ["loc-2"],
      locationNames: ["Northside Dojo"],
    }),
    row("stale", [
      signed("doc-1", 1),
      {
        documentId: "doc-2",
        state: "re_sign",
        activeVersion: 2,
        signedVersion: 1,
        signedAt: new Date("2025-01-01T12:00:00Z"),
        signedByName: "Parent",
        method: "STAFF",
      },
    ]),
    row("new", [unsigned("doc-1", 1), unsigned("doc-2", 2)], {
      guardianName: "Guardian Name",
    }),
  ];
  return {
    documents,
    rows,
    stats: {
      totalStudents: 3,
      compliantStudents: 1,
      studentsWithOutstanding: 2,
      reSignSignatures: 1,
      unsignedSignatures: 2,
    },
  };
}

describe("filterComplianceMatrix", () => {
  it("includes compliant students by default and reports global stats", () => {
    const matrix = makeMatrix();
    const filtered = filterComplianceMatrix(matrix, {});
    expect(filtered.rows.map((row) => row.studentId)).toEqual([
      "compliant",
      "stale",
      "new",
    ]);
    expect(filtered.stats.compliantStudents).toBe(1);
  });

  it("filters by query, location and status", () => {
    const matrix = makeMatrix();
    expect(
      filterComplianceMatrix(matrix, { query: "guardian" }).rows.map(
        (row) => row.studentId,
      ),
    ).toEqual(["new"]);
    expect(
      filterComplianceMatrix(matrix, { locationId: "loc-2" }).rows.map(
        (row) => row.studentId,
      ),
    ).toEqual(["compliant"]);
    expect(
      filterComplianceMatrix(matrix, { status: "compliant" }).rows.map(
        (row) => row.studentId,
      ),
    ).toEqual(["compliant"]);
    expect(
      filterComplianceMatrix(matrix, { status: "outstanding" }).rows.map(
        (row) => row.studentId,
      ),
    ).toEqual(["stale", "new"]);
    expect(
      filterComplianceMatrix(matrix, { status: "re_sign" }).rows.map(
        (row) => row.studentId,
      ),
    ).toEqual(["stale"]);
  });

  it("applies status to the focused document and narrows columns", () => {
    const matrix = makeMatrix();
    const focused = filterComplianceMatrix(matrix, {
      documentId: "doc-1",
      status: "compliant",
    });
    expect(focused.documents.map((document) => document.id)).toEqual(["doc-1"]);
    expect(focused.rows.map((row) => row.studentId)).toEqual([
      "compliant",
      "stale",
    ]);
    const reSignOnDoc2 = filterComplianceMatrix(matrix, {
      documentId: "doc-2",
      status: "re_sign",
    });
    expect(reSignOnDoc2.rows.map((row) => row.studentId)).toEqual(["stale"]);
  });

  it("ignores unknown document ids", () => {
    const matrix = makeMatrix();
    const filtered = filterComplianceMatrix(matrix, {
      documentId: "missing",
    });
    expect(filtered.documents).toHaveLength(2);
    expect(filtered.rows).toHaveLength(3);
  });
});

describe("agreementReminderDedupKey", () => {
  it("keys by student, document and version", () => {
    expect(agreementReminderDedupKey("s1", "d1", 2)).toBe(
      "agreement-reminder:s1:d1:2",
    );
  });
});
