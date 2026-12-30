import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { exportIncidents, listIncidentLocations } from "@/lib/db/incidents";
import {
  incidentHasTime,
  parseIncidentSeverity,
  parseIncidentStatusFilter,
} from "@/lib/schemas/incident";
import { csvEscape } from "@/lib/utils";

const COLUMNS = [
  "Id",
  "OccurredDate",
  "OccurredTime",
  "Title",
  "Student",
  "Location",
  "Severity",
  "Status",
  "MedicalAttentionRequired",
  "ReportedBy",
  "Description",
  "InjuryDescription",
  "TreatmentGiven",
  "ActionsTaken",
  "ClosedAt",
  "ClosingNote",
  "CreatedAt",
];

function isoDateTime(value: Date | null): string {
  return value ? value.toISOString() : "";
}

function timeOf(value: Date): string {
  if (!incidentHasTime(value)) return "";
  return `${String(value.getUTCHours()).padStart(2, "0")}:${String(
    value.getUTCMinutes(),
  ).padStart(2, "0")}`;
}

export async function GET(request: Request) {
  const auth = await requireApiPermission(PERMISSIONS.INCIDENTS_VIEW);

  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(request.url);
  const locations = await listIncidentLocations();
  const searchTerm = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const status = parseIncidentStatusFilter(
    searchParams.get("status") ?? undefined,
  );
  const severity = parseIncidentSeverity(
    searchParams.get("severity") ?? undefined,
  );
  const locationParam = searchParams.get("locationId");
  const locationId = locations.some((location) => location.id === locationParam)
    ? (locationParam ?? undefined)
    : undefined;

  const incidents = await exportIncidents({
    status,
    severity,
    locationId,
    query: searchTerm || undefined,
  });

  const lines = [COLUMNS.join(",")];
  for (const incident of incidents) {
    lines.push(
      [
        incident.id,
        incident.occurredAt.toISOString().slice(0, 10),
        timeOf(incident.occurredAt),
        incident.title,
        incident.studentName ?? "",
        incident.locationName ?? "",
        incident.severity,
        incident.status,
        incident.medicalAttentionRequired ? "Yes" : "No",
        incident.reportedByName ?? "",
        incident.description,
        incident.injuryDescription ?? "",
        incident.treatmentGiven ?? "",
        incident.actionsTaken ?? "",
        isoDateTime(incident.closedAt),
        incident.closingNote ?? "",
        isoDateTime(incident.createdAt),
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
      "Content-Disposition": `attachment; filename="incidents-${date}.csv"`,
    },
  });
}
