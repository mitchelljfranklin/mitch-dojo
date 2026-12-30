import { renderToBuffer } from "@react-pdf/renderer";

import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getStudent } from "@/lib/db/students";
import { getAgreementPdfSource } from "@/lib/db/agreements";
import { resolvePdfBrand } from "@/lib/pdf/brand";
import { AgreementPdfDocument, shapeAgreementPdf } from "@/lib/pdf/agreement";
import { getAgreementPdfLabels } from "@/lib/pdf/labels";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ documentId: string }> },
) {
  const auth = await requireApiPermission(PERMISSIONS.STUDENTS_VIEW);

  if (auth instanceof Response) return auth;
  const { documentId } = await params;
  const studentId = new URL(request.url).searchParams.get("studentId") ?? "";

  const [source, student, brand, labels] = await Promise.all([
    getAgreementPdfSource(studentId, documentId),
    getStudent(studentId),
    resolvePdfBrand(),
    getAgreementPdfLabels(),
  ]);
  if (!source) {
    return new Response("Document not found", { status: 404 });
  }
  if (!student) {
    return new Response("Student not found", { status: 404 });
  }

  const data = shapeAgreementPdf({
    documentTitle: source.title,
    version: source.version,
    bodyMarkdown: source.bodyMarkdown,
    studentName: `${student.firstName} ${student.lastName}`,
    orgName: brand.orgName,
    signature: source.signature,
  });

  const buffer = await renderToBuffer(
    <AgreementPdfDocument brand={brand} data={data} labels={labels} />,
  );

  const fileName = `${source.title}-${student.firstName}-${student.lastName}${
    source.signature ? "-signed" : ""
  }`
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
