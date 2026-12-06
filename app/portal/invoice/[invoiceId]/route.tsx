import { renderToBuffer } from "@react-pdf/renderer";

import { getMembershipsSettings } from "@/lib/settings";
import { getInvoiceDetail } from "@/lib/db/memberships";
import { getPortalAccess, portalAccessHasStudent } from "@/lib/portal-access";
import { resolvePdfBrand } from "@/lib/pdf/brand";
import { InvoicePdfDocument, shapeInvoiceForPdf } from "@/lib/pdf/invoice";
import { getInvoicePdfLabels } from "@/lib/pdf/labels";

export const dynamic = "force-dynamic";

// Token-authorized invoice PDF for the member portal — a member can download
// only an invoice belonging to a student their portal token grants.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ invoiceId: string }> },
) {
  const { invoiceId } = await params;
  const access = await getPortalAccess();

  const detail = await getInvoiceDetail(invoiceId);
  if (!access || !detail || !portalAccessHasStudent(access, detail.studentId)) {
    return new Response("Not found", { status: 404 });
  }

  const [settings, brand, labels] = await Promise.all([
    getMembershipsSettings(),
    resolvePdfBrand(),
    getInvoicePdfLabels(),
  ]);

  const data = shapeInvoiceForPdf({
    number: detail.number,
    status: detail.status,
    issueDate: detail.issueDate,
    dueDate: detail.dueDate,
    locationName: detail.location?.name ?? null,
    notes: detail.notes,
    studentName: `${detail.student.firstName} ${detail.student.lastName}`,
    items: detail.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
    })),
    payments: detail.payments.map((payment) => ({
      amountCents: payment.amountCents,
      method: payment.method,
      paidAt: payment.paidAt,
      reference: payment.reference,
    })),
    currency: settings.currency,
    taxCents: detail.taxCents,
    taxLabel: detail.taxLabel,
  });

  const buffer = await renderToBuffer(
    <InvoicePdfDocument brand={brand} data={data} labels={labels} />,
  );

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="invoice-${detail.number}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
