import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { parseIdParam } from "@/lib/query-params";
import { getCelebrations } from "@/lib/db/reports";
import { csvResponse } from "@/lib/csv-response";
import { csvEscape } from "@/lib/utils";

const BASE_COLUMNS = ["Student", "Day", "Years"];
const GUARDIAN_COLUMNS = ["Guardian", "GuardianEmail", "GuardianPhone"];
const FINAL_COLUMN = "Locations";

export async function GET(request: Request) {
  const auth = await requireApiPermission(PERMISSIONS.ANALYTICS_VIEW);

  if (auth instanceof Response) return auth;
  const canViewStudents = hasPermission(
    auth.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );

  const url = new URL(request.url);
  const rawVariant = url.searchParams.get("variant");
  const variant =
    rawVariant === "all"
      ? "all"
      : rawVariant === "anniversaries"
        ? "anniversaries"
        : "birthdays";
  const locationId =
    parseIdParam(url.searchParams.get("location") ?? undefined) ?? undefined;
  const celebrations = await getCelebrations(new Date(), locationId);
  const entries =
    variant === "all"
      ? [
          ...celebrations.birthdays.map((row) => ({
            kind: "Birthday",
            row,
          })),
          ...celebrations.anniversaries.map((row) => ({
            kind: "Anniversary",
            row,
          })),
        ]
      : variant === "anniversaries"
        ? celebrations.anniversaries.map((row) => ({
            kind: "Anniversary",
            row,
          }))
        : celebrations.birthdays.map((row) => ({ kind: "Birthday", row }));

  const baseColumns =
    variant === "all" ? ["Student", "Type", "Day", "Years"] : BASE_COLUMNS;
  const columns = canViewStudents
    ? [...baseColumns, ...GUARDIAN_COLUMNS, FINAL_COLUMN]
    : [...baseColumns, FINAL_COLUMN];
  const lines = [columns.join(",")];
  for (const { kind, row } of entries) {
    const baseCells =
      variant === "all"
        ? [row.name, kind, row.day, row.years]
        : [row.name, row.day, row.years];
    const cells = canViewStudents
      ? [
          ...baseCells,
          row.guardianName ?? "",
          row.guardianEmail ?? "",
          row.guardianPhone ?? "",
          row.locationNames.join("; "),
        ]
      : [...baseCells, row.locationNames.join("; ")];
    lines.push(cells.map(csvEscape).join(","));
  }

  const csv = "\uFEFF" + lines.join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  const label =
    variant === "all"
      ? "celebrations"
      : variant === "anniversaries"
        ? "anniversaries"
        : "birthdays";
  return csvResponse(csv, `${label}-${date}.csv`);
}
