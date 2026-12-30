import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { imageBufferToDataUrl } from "./image-data-url";

import { AgreementPdfDocument, shapeAgreementPdf } from "./agreement";
import {
  AttendanceSheetPdfDocument,
  shapeAttendanceSheet,
} from "./attendance-sheet";
import type { PdfBrand } from "./brand";
import {
  GradingCandidateListPdfDocument,
  GradingCertificatePdfDocument,
} from "./grading";
import { InvoicePdfDocument, shapeInvoiceForPdf } from "./invoice";
import type {
  AgreementPdfLabels,
  AttendancePdfLabels,
  GradingPdfLabels,
  InvoicePdfLabels,
  ReportCardPdfLabels,
} from "./labels";
import { ReportCardPdfDocument, shapeReportCard } from "./report-card";

const BRAND: PdfBrand = {
  orgName: "Northside Dojo",
  logoDataUrl: null,
  accentHex: "#18181b",
};

const INVOICE_LABELS: InvoicePdfLabels = {
  locale: "es",
  fontFamily: "NotoSans",
  direction: "ltr",
  title: "Factura",
  issued: "Emitida",
  due: "Vence",
  statusVoid: "Anulada",
  statusPaid: "Pagada",
  statusOverdue: "Vencida",
  statusOpen: "Abierta",
  lineItems: "Conceptos",
  description: "Descripción",
  quantity: "Cant.",
  amount: "Importe",
  subtotal: "Subtotal",
  taxFallback: "Impuesto",
  total: "Total",
  payments: "Pagos",
  noPayments: "Todavía no hay pagos registrados.",
  date: "Fecha",
  method: "Método",
  reference: "Referencia",
  balanceDue: "Saldo pendiente",
  notes: "Notas",
  paymentMethods: {
    CASH: "Efectivo",
    BANK_TRANSFER: "Transferencia bancaria",
    CARD_TERMINAL: "Terminal de tarjeta",
    OTHER: "Otro",
  },
  footer: (orgName, number, date) =>
    `Generado por ${orgName} — factura #${number} · ${date}`,
};

const REPORT_CARD_LABELS: ReportCardPdfLabels = {
  locale: "es",
  fontFamily: "NotoSans",
  direction: "ltr",
  documentSuffix: "informe de progreso",
  currentRank: "Rango actual",
  noBelts: "Sin cinturones.",
  since: "desde",
  trainingSummary: "Resumen de entrenamiento",
  sessionsAllTime: "Sesiones asistidas (total)",
  sessionsLast30: "Sesiones asistidas (últimos 30 días)",
  balanceDue: "Saldo pendiente",
  beltHistory: "Historial de cinturones",
  noHistory: "Sin historial.",
  belt: "Cinturón",
  discipline: "Disciplina",
  awarded: "Otorgado",
  progressLine: (date) => `Informe generado el ${date}`,
  footer: (orgName, studentName) =>
    `${orgName} — informe de progreso de ${studentName}`,
};

const ATTENDANCE_LABELS: AttendancePdfLabels = {
  locale: "es",
  fontFamily: "NotoSans",
  direction: "ltr",
  title: "Asistencia",
  trainer: "Instructor",
  cancelled: "Sesión cancelada.",
  roster: "Lista",
  student: "Alumno",
  status: "Estado",
  noStudents: "Sin alumnos.",
  statuses: {
    PRESENT: "Presente",
    LATE: "Tarde",
    EXCUSED: "Justificado",
    ABSENT: "Ausente",
  },
  notes: "Notas",
  studentCount: (count) => `${count} alumnos`,
  notMarked: (count) => `${count} sin marcar`,
  totals: (present, trained) => `${present} presentes · ${trained} entrenados`,
  footer: (orgName, courseName, date) =>
    `${orgName} — asistencia de ${courseName} el ${date}`,
};

const GRADING_LABELS: GradingPdfLabels = {
  locale: "en",
  fontFamily: "NotoSans",
  direction: "ltr",
  candidateTitle: "Grading candidate list",
  columnStudent: "Student",
  columnCurrentBelt: "Current belt",
  columnTargetBelt: "Target belt",
  columnOutcome: "Outcome",
  noCandidates: "No candidates.",
  outcomes: { PENDING: "Pending", PROMOTED: "Promoted", ABSENT: "Absent" },
  candidateFooter: (orgName, eventName, date) =>
    `${orgName} — candidates for ${eventName} on ${date}`,
  certificateTitle: "Certificate of promotion",
  certificateBody: (studentName, beltName, disciplineName, eventName, date) =>
    `${studentName} — ${beltName} — ${disciplineName} — ${eventName} — ${date}`,
  signature: "Instructor signature",
};

const AGREEMENT_LABELS: AgreementPdfLabels = {
  locale: "es",
  fontFamily: "NotoSans",
  direction: "ltr",
  member: "Miembro (o tutor)",
  signature: "Firma",
  date: "Fecha",
  dateSigned: "Fecha de firma",
  versionLine: (version) => `versión ${version}`,
  footer: (orgName, title, version, studentName) =>
    `${orgName} — ${title} (v${version}) de ${studentName}`,
};

function startsWithPdf(buffer: Awaited<ReturnType<typeof renderToBuffer>>) {
  return Buffer.from(buffer).subarray(0, 4).toString() === "%PDF";
}

describe("PDF documents", () => {
  it("renders an invoice with localized labels", async () => {
    const data = shapeInvoiceForPdf({
      number: 42,
      status: "OPEN",
      issueDate: new Date("2026-09-01"),
      dueDate: new Date("2026-09-15"),
      locationName: "Sede Norte",
      notes: null,
      studentName: "Alumno Pdf",
      items: [
        { description: "Mensualidad", quantity: 1, unitPriceCents: 9500 },
      ],
      payments: [
        {
          amountCents: 5000,
          method: "CASH",
          paidAt: new Date("2026-09-05"),
          reference: null,
        },
      ],
      currency: "USD",
      taxCents: 500,
      taxLabel: "IVA",
    });
    const buffer = await renderToBuffer(
      createElement(InvoicePdfDocument, {
        brand: BRAND,
        data,
        labels: INVOICE_LABELS,
      }) as ReactElement<DocumentProps>,
    );
    expect(startsWithPdf(buffer)).toBe(true);
  });

  it("renders a report card with localized labels", async () => {
    const data = shapeReportCard({
      studentName: "Alumno Pdf",
      photoDataUrl: null,
      belts: [
        {
          disciplineName: "Kárate",
          beltName: "Amarillo",
          colorHex: "#facc15",
          awardedAt: new Date("2026-06-01"),
        },
      ],
      trainedTotal: 12,
      trainedLast30Days: 3,
      balanceCents: 0,
      currency: "USD",
      generatedAt: new Date("2026-10-21"),
    });
    const buffer = await renderToBuffer(
      createElement(ReportCardPdfDocument, {
        brand: BRAND,
        data,
        labels: REPORT_CARD_LABELS,
      }) as ReactElement<DocumentProps>,
    );
    expect(startsWithPdf(buffer)).toBe(true);
  });

  it("renders a report card with converted GIF/WebP logo and photo", async () => {
    const makeImage = (format: "gif" | "webp") =>
      sharp({
        create: {
          width: 4,
          height: 4,
          channels: 3,
          background: { r: 20, g: 120, b: 200 },
        },
      })
        .toFormat(format)
        .toBuffer();
    const logoDataUrl = await imageBufferToDataUrl(await makeImage("webp"));
    const photoDataUrl = await imageBufferToDataUrl(await makeImage("gif"));
    expect(logoDataUrl).toContain("data:image/png;base64,");
    expect(photoDataUrl).toContain("data:image/png;base64,");

    const data = shapeReportCard({
      studentName: "Alumno Pdf",
      photoDataUrl,
      belts: [
        {
          disciplineName: "Karate",
          beltName: "Yellow",
          colorHex: "#facc15",
          awardedAt: new Date("2026-06-01"),
        },
      ],
      trainedTotal: 12,
      trainedLast30Days: 3,
      balanceCents: 0,
      currency: "USD",
      generatedAt: new Date("2026-10-21"),
    });
    const buffer = await renderToBuffer(
      createElement(ReportCardPdfDocument, {
        brand: { ...BRAND, logoDataUrl },
        data,
        labels: REPORT_CARD_LABELS,
      }) as ReactElement<DocumentProps>,
    );
    const withoutImages = await renderToBuffer(
      createElement(ReportCardPdfDocument, {
        brand: BRAND,
        data: shapeReportCard({
          studentName: "Alumno Pdf",
          photoDataUrl: null,
          belts: data.belts,
          trainedTotal: 12,
          trainedLast30Days: 3,
          balanceCents: 0,
          currency: "USD",
          generatedAt: new Date("2026-10-21"),
        }),
        labels: REPORT_CARD_LABELS,
      }) as ReactElement<DocumentProps>,
    );
    const countImageObjects = (value: Uint8Array) =>
      (
        Buffer.from(value)
          .toString("latin1")
          .match(/\/Subtype\s*\/Image/g) ?? []
      ).length;
    expect(startsWithPdf(buffer)).toBe(true);
    expect(countImageObjects(buffer)).toBeGreaterThanOrEqual(2);
    expect(countImageObjects(withoutImages)).toBe(0);
  });

  it("renders grading candidate lists and certificates", async () => {
    const candidateList = await renderToBuffer(
      createElement(GradingCandidateListPdfDocument, {
        brand: BRAND,
        labels: GRADING_LABELS,
        data: {
          eventName: "Autumn grading",
          disciplineName: "Karate",
          date: new Date("2026-10-10"),
          time: "09:00",
          locationName: "Main Dojo",
          entries: [
            {
              name: "Ava Patel",
              currentBeltName: "White",
              targetBeltName: "Yellow",
              outcome: "PENDING",
            },
          ],
          generatedAt: new Date(),
        },
      }) as ReactElement<DocumentProps>,
    );
    expect(startsWithPdf(candidateList)).toBe(true);

    const certificates = await renderToBuffer(
      createElement(GradingCertificatePdfDocument, {
        brand: BRAND,
        labels: GRADING_LABELS,
        data: {
          eventName: "Autumn grading",
          disciplineName: "Karate",
          date: new Date("2026-10-10"),
          locationName: "Main Dojo",
          certificates: [{ studentName: "Ava Patel", beltName: "Yellow" }],
          generatedAt: new Date(),
        },
      }) as ReactElement<DocumentProps>,
    );
    expect(startsWithPdf(certificates)).toBe(true);
  });

  it("renders an attendance sheet with localized labels", async () => {
    const data = shapeAttendanceSheet({
      courseName: "Kárate infantil",
      locationName: "Sede Norte",
      trainerName: "Sensei",
      date: new Date("2026-10-21"),
      startTime: "18:00",
      endTime: "19:00",
      status: "SCHEDULED",
      entries: [
        { name: "Alumno Pdf", status: "PRESENT" },
        { name: "Otro Alumno", status: null },
      ],
      generatedAt: new Date("2026-10-21"),
    });
    const buffer = await renderToBuffer(
      createElement(AttendanceSheetPdfDocument, {
        brand: BRAND,
        data,
        labels: ATTENDANCE_LABELS,
      }) as ReactElement<DocumentProps>,
    );
    expect(startsWithPdf(buffer)).toBe(true);
  });

  it("renders an agreement with localized labels", async () => {
    const data = shapeAgreementPdf({
      documentTitle: "Código de conducta",
      version: 2,
      bodyMarkdown: "# Normas\nSé respetuoso.",
      studentName: "Alumno Pdf",
      orgName: "Northside Dojo",
    });
    const buffer = await renderToBuffer(
      createElement(AgreementPdfDocument, {
        brand: BRAND,
        data,
        labels: AGREEMENT_LABELS,
      }) as ReactElement<DocumentProps>,
    );
    expect(startsWithPdf(buffer)).toBe(true);
  });

  it("renders a signed agreement with the signer and markdown content", async () => {
    const data = shapeAgreementPdf({
      documentTitle: "Código de conducta",
      version: 1,
      bodyMarkdown:
        "# Normas\n\nSé **respetuoso**, *puntual*, ***muy importante*** y ~~seguro~~. Lee [la política](https://example.com).\n\n1. Llega a tiempo\n   - Con equipo\n2. Avisa si faltas\n\n| Tema | Regla |\n| --- | --- |\n| Respeto | Siempre |",
      studentName: "Alumno Pdf",
      orgName: "Northside Dojo",
      signature: {
        signedByName: "Tutor Legal",
        signedAt: new Date("2026-10-21T10:30:00Z"),
      },
    });
    const buffer = await renderToBuffer(
      createElement(AgreementPdfDocument, {
        brand: BRAND,
        data,
        labels: AGREEMENT_LABELS,
      }) as ReactElement<DocumentProps>,
    );
    expect(startsWithPdf(buffer)).toBe(true);
  });

  it("renders italic text in locales whose fonts have no italic face", async () => {
    const data = shapeAgreementPdf({
      documentTitle: "同意書",
      version: 1,
      bodyMarkdown: "*強調* と **太字** と ***両方***",
      studentName: "山田 太郎",
      orgName: "Northside Dojo",
    });
    const buffer = await renderToBuffer(
      createElement(AgreementPdfDocument, {
        brand: BRAND,
        data,
        labels: {
          ...AGREEMENT_LABELS,
          locale: "ja",
          fontFamily: "NotoSansJP",
        },
      }) as ReactElement<DocumentProps>,
    );
    expect(startsWithPdf(buffer)).toBe(true);
  });

  it("renders Arabic, Devanagari, and Japanese text with bundled fonts", async () => {
    const samples = [
      {
        locale: "ar",
        fontFamily: "NotoSansArabic" as const,
        direction: "rtl" as const,
        studentName: "محمد أحمد",
      },
      {
        locale: "hi",
        fontFamily: "NotoSansDevanagari" as const,
        direction: "ltr" as const,
        studentName: "आर्यन शर्मा",
      },
      {
        locale: "ja",
        fontFamily: "NotoSansJP" as const,
        direction: "ltr" as const,
        studentName: "山田 太郎",
      },
    ];

    for (const sample of samples) {
      const data = shapeReportCard({
        studentName: sample.studentName,
        photoDataUrl: null,
        belts: [
          {
            disciplineName: sample.studentName,
            beltName: sample.studentName,
            colorHex: "#facc15",
            awardedAt: new Date("2026-06-01"),
          },
        ],
        trainedTotal: 12,
        trainedLast30Days: 3,
        balanceCents: 0,
        currency: "USD",
        generatedAt: new Date("2026-10-21"),
      });
      const buffer = await renderToBuffer(
        createElement(ReportCardPdfDocument, {
          brand: BRAND,
          data,
          labels: {
            ...REPORT_CARD_LABELS,
            locale: sample.locale,
            fontFamily: sample.fontFamily,
            direction: sample.direction,
          },
        }) as ReactElement<DocumentProps>,
      );
      expect(startsWithPdf(buffer), sample.locale).toBe(true);
    }
  });
});
