import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { parseIdParam } from "@/lib/query-params";
import { getAnalyticsRange, parseAnalyticsRange } from "@/lib/analytics-range";
import {
  getAnalyticsOverview,
  getAttendanceTrend,
  getAtRiskStudents,
  getMembersPerLocation,
  getRevenueTrend,
} from "@/lib/db/analytics";
import { listAssignableLocations } from "@/lib/db/locations";
import { csvEscape } from "@/lib/utils";

const COLUMNS = ["Section", "Label", "Value", "Detail"];

export async function GET(request: Request) {
  const auth = await requireApiPermission(PERMISSIONS.ANALYTICS_VIEW);

  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const rangeKey = parseAnalyticsRange(
    url.searchParams.get("range") ?? undefined,
  );
  const range = getAnalyticsRange(rangeKey);
  const locations = await listAssignableLocations();
  const requestedLocationId = parseIdParam(
    url.searchParams.get("location") ?? undefined,
  );
  const locationId =
    requestedLocationId &&
    locations.some((location) => location.id === requestedLocationId)
      ? requestedLocationId
      : undefined;
  const now = new Date();

  const [overview, attendanceTrend, revenueTrend, atRisk, perLocation] =
    await Promise.all([
      getAnalyticsOverview(now, locationId, range.days),
      getAttendanceTrend(range.attendanceWeeks, locationId, now),
      getRevenueTrend(range.revenueMonths, locationId, now),
      getAtRiskStudents(14, 1000, now, locationId),
      getMembersPerLocation(locationId),
    ]);

  const lines = [COLUMNS.join(",")];
  const pushRow = (
    section: string,
    label: string,
    value: string | number,
    detail = "",
  ) => {
    lines.push([section, label, value, detail].map(csvEscape).join(","));
  };

  pushRow(
    "Overview",
    "ActiveStudents",
    overview.activeStudents,
    `joined in range: ${overview.newActiveInRange}`,
  );
  pushRow(
    "Overview",
    "OpenTrialsNeedingFollowUp",
    overview.openTrialsNeedingFollowUp,
    `total trials: ${overview.trialStudents}`,
  );
  pushRow("Overview", "ActiveEnrollments", overview.activeEnrollments);
  pushRow(
    "Overview",
    "CollectedInRangeCents",
    overview.collectedInRangeCents,
    `payments: ${overview.paymentsInRange}`,
  );

  for (const bucket of attendanceTrend) {
    pushRow(
      "AttendanceTrend",
      bucket.weekStart,
      bucket.attendances,
      `unique: ${bucket.uniqueAttendees}; sessions: ${bucket.sessionsHeld}`,
    );
  }
  for (const bucket of revenueTrend) {
    pushRow(
      "RevenueTrend",
      bucket.month,
      bucket.collectedCents,
      `payments: ${bucket.payments}`,
    );
  }
  for (const student of atRisk) {
    pushRow(
      "AtRisk",
      student.name,
      student.daysSince,
      student.lastAttendedAt
        ? `last attended ${student.lastAttendedAt.toISOString().slice(0, 10)}`
        : "never trained",
    );
  }
  for (const row of perLocation) {
    pushRow("MembersPerLocation", row.locationName, row.members);
  }

  const csv = "\uFEFF" + lines.join("\r\n");
  const date = now.toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="analytics-${rangeKey}-${date}.csv"`,
    },
  });
}
