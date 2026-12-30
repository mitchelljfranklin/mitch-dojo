import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { parseIdParam } from "@/lib/query-params";
import { parseReportDays } from "@/lib/report-filters";
import { getAttendanceRates } from "@/lib/db/reports";
import { csvEscape } from "@/lib/utils";

const COLUMNS = ["Student", "Attended", "Eligible", "RatePercent"];

export async function GET(request: Request) {
  const auth = await requireApiPermission(PERMISSIONS.ANALYTICS_VIEW);

  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const days = parseReportDays(url.searchParams.get("days") ?? undefined);
  const locationId =
    parseIdParam(url.searchParams.get("location") ?? undefined) ?? undefined;
  const report = await getAttendanceRates(days, locationId);
  const lines = [COLUMNS.join(",")];
  for (const row of report.rows) {
    lines.push(
      [row.name, row.attended, row.eligible, row.ratePercent ?? ""]
        .map(csvEscape)
        .join(","),
    );
  }

  const csv = "\uFEFF" + lines.join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="attendance-rates-${days}d-${date}.csv"`,
    },
  });
}
