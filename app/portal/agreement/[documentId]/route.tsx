import { renderToBuffer } from "@react-pdf/renderer";

import { getStudent } from "@/lib/db/students";
import { getAgreementPdfSource } from "@/lib/db/agreements";
import { getPortalAccess, portalAccessHasStudent } from "@/lib/portal-access";
import { resolvePdfBrand } from "@/lib/pdf/brand";
import { AgreementPdfDocument, shapeAgreementPdf } from "@/lib/pdf/agreement";
import { getAgreementPdfLabels } from "@/lib/pdf/labels";

export const dynamic = "force-dynamic";

// Token-authorized agreement PDF for the member portal — the token must grant
// the student named in the query string.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await params;
  const access = await getPortalAccess();
  const studentId = new URL(request.url).searchParams.get("studentId") ?? "";

  if (!access || !studentId || !portalAccessHasStudent(access, studentId)) {
    return new Response("Not found", { status: 404 });
  }

  const [source, student, brand, labels] = await Promise.all([
    getAgreementPdfSource(studentId, documentId, { requireEnabled: true }),
    getStudent(studentId),
    resolvePdfBrand(),
    getAgreementPdfLabels(),
  ]);
  if (!source || !student) {
    return new Response("Not found", { status: 404 });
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
