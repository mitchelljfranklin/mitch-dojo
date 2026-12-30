import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { csvEscape } from "@/lib/utils";

const COLUMNS = [
  "Email",
  "FirstName",
  "LastName",
  "Discipline",
  "Belt",
  "AwardedAt",
  "Notes",
];

export async function GET() {
  const auth = await requireApiPermission(PERMISSIONS.BELTS_VIEW);

  if (auth instanceof Response) return auth;

  const rows = await prisma.studentBelt.findMany({
    orderBy: [
      { awardedAt: "asc" },
      { student: { lastName: "asc" } },
      { student: { firstName: "asc" } },
      { id: "asc" },
    ],
    select: {
      beltName: true,
      awardedAt: true,
      notes: true,
      student: {
        select: { firstName: true, lastName: true, email: true },
      },
      beltRangeEntry: {
        select: { discipline: { select: { name: true } } },
      },
    },
  });

  const lines = [COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.student.email ?? "",
        row.student.firstName,
        row.student.lastName,
        row.beltRangeEntry?.discipline.name ?? "",
        row.beltName,
        row.awardedAt.toISOString().slice(0, 10),
        row.notes ?? "",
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
      "Content-Disposition": `attachment; filename="belt-history-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
