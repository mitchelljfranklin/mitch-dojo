import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { exportStudents } from "@/lib/db/students";
import { countryName } from "@/lib/countries";
import {
  parseStudentSegment,
  parseStudentStatus,
  STUDENT_STATUS_LABELS,
  type StudentStatus,
} from "@/lib/schemas/student";
import { csvEscape } from "@/lib/utils";

const COLUMNS = [
  "Id",
  "FirstName",
  "LastName",
  "Email",
  "Phone",
  "DateOfBirth",
  "Status",
  "AddressLine",
  "City",
  "State",
  "Postcode",
  "Country",
  "GuardianName",
  "GuardianEmail",
  "GuardianPhone",
  "GuardianRelationship",
  "EmergencyContactName",
  "EmergencyContactPhone",
  "Locations",
  "PrimaryLocation",
  "Disciplines",
  "Notes",
];

const MAX_EXPORT_IDS = 500;
const MAX_ID_LENGTH = 64;
const MAX_QUERY_LENGTH = 100;

function isoDateOrNull(value: Date | null): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

function parseSafeId(value: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ID_LENGTH) return undefined;
  return trimmed;
}

export type ParsedExportIds = {
  provided: boolean;
  ids: string[];
};

export function parseExportIds(searchParams: URLSearchParams): ParsedExportIds {
  const values = [
    ...searchParams.getAll("ids"),
    ...searchParams.getAll("ids[]"),
  ];
  if (values.length === 0) return { provided: false, ids: [] };
  const ids = values
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter((value) => value.length > 0 && value.length <= MAX_ID_LENGTH);
  return {
    provided: true,
    ids: [...new Set(ids)].slice(0, MAX_EXPORT_IDS),
  };
}

export async function GET(request: Request) {
  const auth = await requireApiPermission(PERMISSIONS.STUDENTS_VIEW);

  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(request.url);
  const parsedIds = parseExportIds(searchParams);
  if (parsedIds.provided && parsedIds.ids.length === 0) {
    return new Response(JSON.stringify({ error: "No valid student ids." }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
  const query =
    (searchParams.get("query") ?? "").trim().slice(0, MAX_QUERY_LENGTH) ||
    undefined;
  const status = parseStudentStatus(searchParams.get("status") ?? undefined);
  const locationId = parseSafeId(searchParams.get("locationId"));
  const disciplineId = parseSafeId(searchParams.get("disciplineId"));
  const segment = parseStudentSegment(searchParams.get("segment") ?? undefined);

  const students = await exportStudents({
    ...(parsedIds.provided ? { ids: parsedIds.ids } : {}),
    filters: {
      query,
      status,
      locationId,
      disciplineId,
      segment,
    },
  });
  const lines = [COLUMNS.join(",")];

  for (const student of students) {
    const primary =
      student.locations.find((location) => location.isPrimary)?.name ?? "";
    const allLocations = student.locations.map((location) => location.name);
    lines.push(
      [
        student.id,
        student.firstName,
        student.lastName,
        student.email ?? "",
        student.phone ?? "",
        isoDateOrNull(student.dateOfBirth),
        STUDENT_STATUS_LABELS[student.status as StudentStatus] ??
          student.status,
        student.addressLine ?? "",
        student.city ?? "",
        student.state ?? "",
        student.postcode ?? "",
        student.country ? countryName(student.country) : "",
        student.guardianName ?? "",
        student.guardianEmail ?? "",
        student.guardianPhone ?? "",
        student.guardianRelationship ?? "",
        student.emergencyContactName ?? "",
        student.emergencyContactPhone ?? "",
        allLocations.join("; "),
        primary && allLocations.length > 1 ? primary : "",
        student.disciplines.join("; "),
        student.notes ?? "",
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
      "Content-Disposition": `attachment; filename="students-${date}.csv"`,
    },
  });
}
