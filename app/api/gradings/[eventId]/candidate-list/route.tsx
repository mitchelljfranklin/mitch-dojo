import { renderToBuffer } from "@react-pdf/renderer";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getGradingEvent, getGradingEventReadiness } from "@/lib/db/gradings";
import { resolvePdfBrand } from "@/lib/pdf/brand";
import { GradingCandidateListPdfDocument } from "@/lib/pdf/grading";
import { getGradingPdfLabels } from "@/lib/pdf/labels";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  await requirePermission(PERMISSIONS.BELTS_VIEW);
  const { eventId } = await params;
  const event = await getGradingEvent(eventId);
  if (!event) {
    return new Response("Grading event not found", { status: 404 });
  }
  const studentIds = event.students.map((row) => row.student.id);
  const [readiness, brand, labels] = await Promise.all([
    getGradingEventReadiness(event.disciplineId, studentIds),
    resolvePdfBrand(),
    getGradingPdfLabels(),
  ]);

  const buffer = await renderToBuffer(
    <GradingCandidateListPdfDocument
      brand={brand}
      labels={labels}
      data={{
        eventName: event.name,
        disciplineName: event.discipline.name,
        date: event.date,
        time: event.time,
        locationName: event.location?.name ?? null,
        entries: event.students.map((row) => ({
          name: `${row.student.firstName} ${row.student.lastName}`,
          currentBeltName:
            readiness.get(row.student.id)?.currentBeltName ?? null,
          targetBeltName: row.targetBeltRangeEntry?.name ?? null,
          outcome: row.outcome,
        })),
        generatedAt: new Date(),
      }}
    />,
  );

  const fileName = `grading-candidates-${event.name}-${event.date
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
