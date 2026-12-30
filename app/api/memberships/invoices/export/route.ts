import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { parseIdParam } from "@/lib/query-params";
import { listInvoicesForExport } from "@/lib/db/memberships";
import { listAssignableLocations } from "@/lib/db/locations";
import { getMembershipsSettings } from "@/lib/settings";
import { csvEscape } from "@/lib/utils";

const COLUMNS = [
  "Number",
  "Student",
  "Location",
  "Status",
  "Overdue",
  "IssueDate",
  "DueDate",
  "Total",
  "Paid",
  "Balance",
  "Currency",
];

export async function GET(request: Request) {
  const auth = await requireApiPermission(PERMISSIONS.MEMBERSHIPS_VIEW);

  if (auth instanceof Response) return auth;
  const url = new URL(request.url);
  const statusRaw = url.searchParams.get("status");
  const overdueOnly = statusRaw === "OVERDUE";
  const status =
    statusRaw === "OPEN" || statusRaw === "PAID" || statusRaw === "VOID"
      ? statusRaw
      : undefined;
  const studentId = parseIdParam(
    url.searchParams.get("studentId") ?? undefined,
  );
  const search = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const requestedLocationId = parseIdParam(
    url.searchParams.get("location") ?? undefined,
  );
  const locations = await listAssignableLocations();
  const locationFilter =
    requestedLocationId &&
    locations.some(
      (location) => location.id === requestedLocationId && location.isActive,
    )
      ? requestedLocationId
      : undefined;

  const [settings, rows] = await Promise.all([
    getMembershipsSettings(),
    listInvoicesForExport({
      status: overdueOnly ? undefined : status,
      overdueOnly,
      studentId,
      studentName: search,
      locationId: locationFilter,
    }),
  ]);
  const { currency } = settings;

  const lines = [COLUMNS.join(",")];
  for (const row of rows) {
    const displayStatus = row.isOverdue ? "OVERDUE" : row.status;
    lines.push(
      [
        row.number,
        `${row.student.firstName} ${row.student.lastName}`,
        row.location?.name ?? "",
        displayStatus,
        row.isOverdue ? "yes" : "no",
        row.issueDate.toISOString().slice(0, 10),
        row.dueDate.toISOString().slice(0, 10),
        (row.financials.totalCents / 100).toFixed(2),
        (row.financials.paidCents / 100).toFixed(2),
        (row.financials.balanceCents / 100).toFixed(2),
        currency,
      ]
        .map(csvEscape)
        .join(","),
    );
  }

  const csv = "\uFEFF" + lines.join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="invoices-${date}.csv"`,
    },
  });
}
