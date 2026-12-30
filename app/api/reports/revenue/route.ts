import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { parseIdParam } from "@/lib/query-params";
import { parseReportMonths } from "@/lib/report-filters";
import { getRevenueReport } from "@/lib/db/reports";
import { csvEscape } from "@/lib/utils";

const COLUMNS = [
  "Section",
  "Plan",
  "BillingPeriod",
  "Payments",
  "CollectedCents",
  "ActiveEnrollments",
  "MonthlyEstimateCents",
];

export async function GET(request: Request) {
  const auth = await requireApiPermission(PERMISSIONS.ANALYTICS_VIEW);

  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const months = parseReportMonths(url.searchParams.get("months") ?? undefined);
  const locationId =
    parseIdParam(url.searchParams.get("location") ?? undefined) ?? undefined;
  const report = await getRevenueReport(months, new Date(), locationId);
  const lines = [COLUMNS.join(",")];

  for (const row of report.byPlan) {
    lines.push(
      ["Collected", row.planName, "", row.payments, row.collectedCents, "", ""]
        .map(csvEscape)
        .join(","),
    );
  }
  for (const row of report.recurring.byPlan) {
    lines.push(
      [
        "Recurring",
        row.planName,
        row.billingPeriod ?? "",
        "",
        "",
        row.activeEnrollments,
        row.monthlyCents,
      ]
        .map(csvEscape)
        .join(","),
    );
  }

  lines.push(
    [
      "Outstanding",
      "Open balance",
      "",
      report.outstandingInvoices,
      report.outstandingCents,
      "",
      "",
    ]
      .map(csvEscape)
      .join(","),
  );

  const csv = "\uFEFF" + lines.join("\r\n");

  const date = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="revenue-${months}m-${date}.csv"`,
    },
  });
}
