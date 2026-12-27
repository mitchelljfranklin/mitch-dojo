import { describe, expect, it } from "vitest";

import {
  buildImportPreview,
  buildImportSummary,
  IMPORT_TEMPLATES,
  type ImportPreviewRow,
} from "@/lib/imports/review";

describe("buildImportPreview", () => {
  it("counts valid, error and duplicate rows accurately", () => {
    const rows: ImportPreviewRow[] = [
      { rowNumber: 2, label: "A", status: "valid", messages: [] },
      { rowNumber: 3, label: "B", status: "error", messages: ["bad"] },
      { rowNumber: 4, label: "C", status: "duplicate", messages: [] },
    ];
    const preview = buildImportPreview(rows);
    expect(preview).toMatchObject({
      total: 3,
      valid: 1,
      errors: 1,
      duplicates: 1,
    });
    expect(preview.rows).toHaveLength(3);
  });

  it("caps displayed rows while keeping totals over the whole file", () => {
    const rows = Array.from({ length: 305 }, (_, index) => ({
      rowNumber: index + 2,
      label: `Row ${index}`,
      status: "valid" as const,
      messages: [],
    }));
    const preview = buildImportPreview(rows);
    expect(preview.total).toBe(305);
    expect(preview.valid).toBe(305);
    expect(preview.rows).toHaveLength(300);
    expect(preview.truncated).toBe(true);
  });

  it("retains error messages from rows beyond the preview slice", () => {
    const rows: ImportPreviewRow[] = [
      ...Array.from({ length: 300 }, (_, index) => ({
        rowNumber: index + 2,
        label: `Row ${index}`,
        status: "valid" as const,
        messages: [],
      })),
      {
        rowNumber: 302,
        label: "Late failure",
        status: "error",
        messages: ["Row 302: bad value"],
      },
    ];
    const preview = buildImportPreview(rows);
    expect(preview.rows).toHaveLength(300);
    expect(preview.errors).toBe(1);
    expect(preview.errorMessages).toEqual(["Row 302: bad value"]);
  });
});

describe("buildImportSummary", () => {
  it("normalises duplicate/skipped counts and keeps the first five errors", () => {
    const summary = buildImportSummary({
      created: 4,
      duplicates: 2,
      failed: 1,
      errors: ["e1", "e2", "e3", "e4", "e5", "e6"],
    });
    expect(summary).toEqual({
      created: 4,
      skipped: 2,
      duplicates: 2,
      failed: 1,
      errors: ["e1", "e2", "e3", "e4", "e5"],
    });
  });
});

describe("IMPORT_TEMPLATES", () => {
  it("provides a sample CSV for all four imports", () => {
    for (const template of Object.values(IMPORT_TEMPLATES)) {
      expect(template.filename.endsWith(".csv")).toBe(true);
      expect(template.content.split("\n").length).toBeGreaterThan(1);
    }
  });

  it("documents emergency contacts and student names in the sample headers", () => {
    expect(IMPORT_TEMPLATES.students.content).toContain(
      "EmergencyContactName,EmergencyContactPhone",
    );
    expect(IMPORT_TEMPLATES.belts.content).toContain("FirstName,LastName");
  });
});
