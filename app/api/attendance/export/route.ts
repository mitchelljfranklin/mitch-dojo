import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { csvEscape } from "@/lib/utils";

const COLUMNS = ["Date", "Course", "Email", "FirstName", "LastName", "Status"];

export async function GET() {
  const auth = await requireApiPermission(PERMISSIONS.ATTENDANCE_VIEW);

  if (auth instanceof Response) return auth;

  const rows = await prisma.attendance.findMany({
    orderBy: [
      { session: { date: "asc" } },
      { session: { startTime: "asc" } },
      { student: { lastName: "asc" } },
      { student: { firstName: "asc" } },
      { id: "asc" },
    ],
    select: {
      status: true,
      session: {
        select: {
          date: true,
          course: { select: { name: true } },
        },
      },
      student: {
        select: { firstName: true, lastName: true, email: true },
      },
    },
  });

  const lines = [COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.session.date.toISOString().slice(0, 10),
        row.session.course.name,
        row.student.email ?? "",
        row.student.firstName,
        row.student.lastName,
        row.status,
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
      "Content-Disposition": `attachment; filename="attendance-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
