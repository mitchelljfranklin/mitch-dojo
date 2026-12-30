import { renderToBuffer } from "@react-pdf/renderer";

import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getStudent } from "@/lib/db/students";
import { getStudentBeltHistory } from "@/lib/db/belts";
import { prisma } from "@/lib/prisma";
import { getMembershipsSettings } from "@/lib/settings";
import { TRAINED_STATUSES } from "@/lib/schemas/attendance";
import { resolvePdfBrand } from "@/lib/pdf/brand";
import { loadPdfImageDataUrl } from "@/lib/pdf/image-data-url";
import { ReportCardPdfDocument, shapeReportCard } from "@/lib/pdf/report-card";
import { getReportCardPdfLabels } from "@/lib/pdf/labels";
import { computeInvoiceFinancials } from "@/lib/db/memberships";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ studentId: string }> },
) {
  const auth = await requireApiPermission(PERMISSIONS.STUDENTS_VIEW);
  if (auth instanceof Response) return auth;
  const user = auth;
  const canViewMemberships = hasPermission(
    user.permissions,
    PERMISSIONS.MEMBERSHIPS_VIEW,
  );
  const { studentId } = await params;

  const student = await getStudent(studentId);
  if (!student) {
    return new Response("Student not found", { status: 404 });
  }

  const today = new Date();
  const thirtyDaysAgo = new Date(today.getTime() - 30 * 86_400_000);

  const [
    belts,
    membershipData,
    brand,
    labels,
    photoDataUrl,
    trainedTotal,
    trainedLast30Days,
  ] = await Promise.all([
    getStudentBeltHistory(studentId),
    canViewMemberships
      ? Promise.all([
          prisma.invoice.findMany({
            where: { studentId, status: "OPEN" },
            include: {
              items: { select: { quantity: true, unitPriceCents: true } },
              payments: { select: { amountCents: true } },
            },
          }),
          getMembershipsSettings(),
        ])
      : Promise.resolve(null),
    resolvePdfBrand(),
    getReportCardPdfLabels(),
    loadPdfImageDataUrl(student.photoKey),
    // Generic training summary (Present + Late), not per-discipline.
    prisma.attendance.count({
      where: {
        studentId,
        status: { in: [...TRAINED_STATUSES] },
      },
    }),
    prisma.attendance.count({
      where: {
        studentId,
        status: { in: [...TRAINED_STATUSES] },
        session: { date: { gte: thirtyDaysAgo } },
      },
    }),
  ]);
  const openInvoices = membershipData ? membershipData[0] : [];
  const settings = membershipData ? membershipData[1] : null;
  const balanceCents = canViewMemberships
    ? openInvoices.reduce(
        (sum, invoice) => sum + computeInvoiceFinancials(invoice).balanceCents,
        0,
      )
    : null;

  const data = shapeReportCard({
    studentName: `${student.firstName} ${student.lastName}`,
    photoDataUrl,
    belts: belts.flatMap((belt) =>
      belt.beltRangeEntry
        ? [
            {
              disciplineName: belt.beltRangeEntry.discipline.name,
              beltName: belt.beltRangeEntry.name,
              colorHex: belt.beltRangeEntry.colorHex,
              awardedAt: belt.awardedAt,
            },
          ]
        : [],
    ),
    trainedTotal,
    trainedLast30Days,
    balanceCents,
    currency: settings?.currency ?? "USD",
    generatedAt: today,
  });

  const buffer = await renderToBuffer(
    <ReportCardPdfDocument brand={brand} data={data} labels={labels} />,
  );

  const fileName = `report-${student.firstName}-${student.lastName}`
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-");

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
