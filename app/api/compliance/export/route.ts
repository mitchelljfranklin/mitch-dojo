import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  filterComplianceMatrix,
  listComplianceMatrix,
} from "@/lib/db/agreements";
import { listAssignableLocations } from "@/lib/db/locations";
import { parseComplianceStatusFilter } from "@/lib/schemas/compliance";
import { csvEscape } from "@/lib/utils";

const COLUMNS = [
  "StudentId",
  "FirstName",
  "LastName",
  "Status",
  "GuardianName",
  "Locations",
  "Document",
  "ActiveVersion",
  "CellState",
  "SignedVersion",
  "SignedAt",
  "SignedByName",
  "Method",
];

const CELL_STATE_LABELS = {
  signed: "Signed",
  re_sign: "Re-sign required",
  unsigned: "Not signed",
} as const;

function isoDateOrNull(value: Date | null): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

export async function GET(request: Request) {
  const auth = await requireApiPermission(PERMISSIONS.STUDENTS_VIEW);

  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(request.url);
  const [matrix, locations] = await Promise.all([
    listComplianceMatrix(),
    listAssignableLocations(),
  ]);
  const searchTerm = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const status = parseComplianceStatusFilter(
    searchParams.get("status") ?? undefined,
  );
  const locationParam = searchParams.get("locationId");
  const locationId = locations.some((location) => location.id === locationParam)
    ? (locationParam ?? undefined)
    : undefined;
  const documentParam = searchParams.get("documentId");
  const documentId = matrix.documents.some(
    (document) => document.id === documentParam,
  )
    ? (documentParam ?? undefined)
    : undefined;

  const filtered = filterComplianceMatrix(matrix, {
    query: searchTerm,
    locationId,
    documentId,
    status,
  });

  const lines = [COLUMNS.join(",")];
  for (const row of filtered.rows) {
    for (const document of filtered.documents) {
      const cell = row.cells.find((item) => item.documentId === document.id);
      if (!cell) continue;
      lines.push(
        [
          row.studentId,
          row.firstName,
          row.lastName,
          row.status,
          row.guardianName ?? "",
          row.locationNames.join("; "),
          document.title,
          document.version,
          CELL_STATE_LABELS[cell.state],
          cell.signedVersion ?? "",
          isoDateOrNull(cell.signedAt),
          cell.signedByName ?? "",
          cell.method ?? "",
        ]
          .map(csvEscape)
          .join(","),
      );
    }
  }

  const csv = "\uFEFF" + lines.join("\r\n");
  const date = new Date().toISOString().slice(0, 10);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="compliance-${date}.csv"`,
    },
  });
}
