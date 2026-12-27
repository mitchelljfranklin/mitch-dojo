export type ImportRowStatus = "valid" | "error" | "duplicate";

export type ImportPreviewRow = {
  rowNumber: number;
  label: string;
  status: ImportRowStatus;
  messages: string[];
};

export type ImportPreview = {
  total: number;
  valid: number;
  errors: number;
  duplicates: number;
  rows: ImportPreviewRow[];
  errorMessages: string[];
  truncated?: boolean;
};

export type ImportPreviewState =
  | { ok: true; preview: ImportPreview }
  | { ok: false; error: string }
  | undefined;

export type ImportSummary = {
  created: number;
  skipped: number;
  duplicates: number;
  failed: number;
  errors: string[];
};

export type ImportCommitState =
  | { ok: true; message: string; summary: ImportSummary }
  | { ok: false; error: string }
  | undefined;

export type ImportKind = "students" | "attendance" | "belts" | "memberships";

const PREVIEW_ROW_LIMIT = 300;

export function buildImportPreview(
  rows: ImportPreviewRow[],
  includeRows = true,
): ImportPreview {
  let valid = 0;
  let errors = 0;
  let duplicates = 0;
  const errorMessages: string[] = [];
  for (const row of rows) {
    if (row.status === "valid") valid++;
    else if (row.status === "error") {
      errors++;
      for (const message of row.messages) {
        if (message) errorMessages.push(message);
      }
    } else duplicates++;
  }
  const truncated = rows.length > PREVIEW_ROW_LIMIT;
  return {
    total: rows.length,
    valid,
    errors,
    duplicates,
    rows:
      includeRows && truncated
        ? rows.slice(0, PREVIEW_ROW_LIMIT)
        : includeRows
          ? rows
          : [],
    errorMessages,
    ...(truncated ? { truncated: true } : {}),
  };
}

export function buildImportSummary(
  partial: Omit<ImportSummary, "skipped" | "duplicates"> & {
    skipped?: number;
    duplicates?: number;
  },
): ImportSummary {
  const duplicates = partial.duplicates ?? partial.skipped ?? 0;
  const skipped = partial.skipped ?? duplicates;
  return {
    created: partial.created,
    skipped,
    duplicates,
    failed: partial.failed,
    errors: partial.errors.slice(0, 5),
  };
}

export const IMPORT_TEMPLATES: Record<
  ImportKind,
  { filename: string; content: string }
> = {
  students: {
    filename: "students-template.csv",
    content:
      "FirstName,LastName,Email,Phone,DateOfBirth,EmergencyContactName,EmergencyContactPhone,GuardianName,GuardianEmail,GuardianPhone,Status,Locations,PrimaryLocation,Notes\nJane,Doe,jane@example.com,0400 100 100,1990-05-14,Emergency Contact,0400 100 102,Jane Parent,parent@example.com,0400 100 101,ACTIVE,Main Dojo,Main Dojo,Example row\n",
  },
  attendance: {
    filename: "attendance-history-template.csv",
    content:
      "Date,Course,Email,FirstName,LastName,Status\n2026-01-15,Main Dojo Karate,jane@example.com,Jane,Doe,PRESENT\n",
  },
  belts: {
    filename: "belt-history-template.csv",
    content:
      "Email,FirstName,LastName,Belt,AwardedAt,Notes\njane@example.com,Jane,Doe,White,2025-06-01,Example row\n",
  },
  memberships: {
    filename: "enrollments-template.csv",
    content:
      "Email,FirstName,LastName,Plan,StartDate\njane@example.com,Jane,Doe,Adult monthly,2026-09-01\n",
  },
};
