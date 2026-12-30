import { renderToBuffer } from "@react-pdf/renderer";

import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getGradingEvent } from "@/lib/db/gradings";
import { resolvePdfBrand } from "@/lib/pdf/brand";
import { GradingCertificatePdfDocument } from "@/lib/pdf/grading";
import { getGradingPdfLabels } from "@/lib/pdf/labels";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const auth = await requireApiPermission(PERMISSIONS.BELTS_VIEW);

  if (auth instanceof Response) return auth;
  const { eventId } = await params;
  const event = await getGradingEvent(eventId);
  if (!event) {
    return new Response("Grading event not found", { status: 404 });
  }
  const promoted = event.students.filter((row) => row.outcome === "PROMOTED");
  if (promoted.length === 0) {
    return new Response("No promoted candidates yet", { status: 404 });
  }

  const [brand, labels] = await Promise.all([
    resolvePdfBrand(),
    getGradingPdfLabels(),
  ]);

  const buffer = await renderToBuffer(
    <GradingCertificatePdfDocument
      brand={brand}
      labels={labels}
      data={{
        eventName: event.name,
        disciplineName: event.discipline.name,
        date: event.date,
        locationName: event.location?.name ?? null,
        certificates: promoted.map((row) => ({
          studentName: `${row.student.firstName} ${row.student.lastName}`,
          beltName: row.targetBeltRangeEntry?.name ?? "—",
        })),
        generatedAt: new Date(),
      }}
    />,
  );

  const fileName = `grading-certificates-${event.name}-${event.date
    .toISOString()
    .slice(0, 10)}`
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
