import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { parseIdParam } from "@/lib/query-params";
import { getCelebrations } from "@/lib/db/reports";
import { csvEscape } from "@/lib/utils";

const COLUMNS = [
  "Student",
  "Day",
  "Years",
  "Guardian",
  "GuardianEmail",
  "GuardianPhone",
  "Locations",
];

export async function GET(request: Request) {
  const auth = await requireApiPermission(PERMISSIONS.ANALYTICS_VIEW);

  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const variant = url.searchParams.get("variant");
  const locationId =
    parseIdParam(url.searchParams.get("location") ?? undefined) ?? undefined;
  const celebrations = await getCelebrations(new Date(), locationId);
  const rows =
    variant === "anniversaries"
      ? celebrations.anniversaries
      : celebrations.birthdays;

  const lines = [COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.name,
        row.day,
        row.years,
        row.guardianName ?? "",
        row.guardianEmail ?? "",
        row.guardianPhone ?? "",
        row.locationNames.join("; "),
      ]
        .map(csvEscape)
        .join(","),
    );
  }

  const csv = "\uFEFF" + lines.join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  const label = variant === "anniversaries" ? "anniversaries" : "birthdays";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${label}-${date}.csv"`,
    },
  });
}
