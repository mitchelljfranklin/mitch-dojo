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
  const variant = url.searchParams.get("variant");
  const locationId =
    parseIdParam(url.searchParams.get("location") ?? undefined) ?? undefined;
  const celebrations = await getCelebrations(new Date(), locationId);
  const rows =
    variant === "anniversaries"
      ? celebrations.anniversaries
      : celebrations.birthdays;

  const columns = canViewStudents
    ? [...BASE_COLUMNS, ...GUARDIAN_COLUMNS, FINAL_COLUMN]
    : [...BASE_COLUMNS, FINAL_COLUMN];
  const lines = [columns.join(",")];
  for (const row of rows) {
    const cells = canViewStudents
      ? [
          row.name,
          row.day,
          row.years,
          row.guardianName ?? "",
          row.guardianEmail ?? "",
          row.guardianPhone ?? "",
          row.locationNames.join("; "),
        ]
      : [row.name, row.day, row.years, row.locationNames.join("; ")];
    lines.push(cells.map(csvEscape).join(","));
  }

  const csv = "\uFEFF" + lines.join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  const label = variant === "anniversaries" ? "anniversaries" : "birthdays";
  return csvResponse(csv, `${label}-${date}.csv`);
}
