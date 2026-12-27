import { Document, Page, Text, View } from "@react-pdf/renderer";

import { formatDateUtc } from "@/lib/utils";

import { PdfBrandHeader, pdfStyles, type PdfBrand } from "./brand";
import type { GradingPdfLabels } from "./labels";

export type GradingCandidateListInput = {
  eventName: string;
  disciplineName: string;
  date: Date;
  time: string | null;
  locationName: string | null;
  entries: {
    name: string;
    currentBeltName: string | null;
    targetBeltName: string | null;
    outcome: string;
  }[];
  generatedAt: Date;
};

export type GradingCertificateInput = {
  eventName: string;
  disciplineName: string;
  date: Date;
  locationName: string | null;
  certificates: { studentName: string; beltName: string }[];
  generatedAt: Date;
};

const CELL_NAME = { flex: 1.5 };
const CELL_BELT = { flex: 1 };
const CELL_OUTCOME = { width: 74, textAlign: "right" as const };

export function GradingCandidateListPdfDocument({
  brand,
  data,
  labels,
}: {
  brand: PdfBrand;
  data: GradingCandidateListInput;
  labels: GradingPdfLabels;
}) {
  const date = formatDateUtc(data.date, labels.locale);
  const meta = [date, data.time, data.locationName, data.disciplineName]
    .filter(Boolean)
    .join(" · ");

  return (
    <Document
      title={`${labels.candidateTitle} — ${data.eventName}`}
      author={brand.orgName}
    >
      <Page
        size="A4"
        style={[
          pdfStyles.page,
          { fontFamily: labels.fontFamily, direction: labels.direction },
        ]}
      >
        <PdfBrandHeader brand={brand} />
        <Text style={{ fontWeight: "bold", fontSize: 16 }}>
          {labels.candidateTitle} — {data.eventName}
        </Text>
        <Text style={pdfStyles.muted}>{meta}</Text>

        <View style={[pdfStyles.tableHeader, { marginTop: 14 }]}>
          <Text style={CELL_NAME}>{labels.columnStudent}</Text>
          <Text style={CELL_BELT}>{labels.columnCurrentBelt}</Text>
          <Text style={CELL_BELT}>{labels.columnTargetBelt}</Text>
          <Text style={CELL_OUTCOME}>{labels.columnOutcome}</Text>
        </View>
        {data.entries.length === 0 ? (
          <Text style={pdfStyles.muted}>{labels.noCandidates}</Text>
        ) : (
          data.entries.map((entry, index) => (
            <View key={index} style={pdfStyles.tableRow} wrap={false}>
              <Text style={CELL_NAME}>{entry.name}</Text>
              <Text style={CELL_BELT}>{entry.currentBeltName ?? "—"}</Text>
              <Text style={CELL_BELT}>{entry.targetBeltName ?? "—"}</Text>
              <Text style={CELL_OUTCOME}>
                {labels.outcomes[entry.outcome] ?? entry.outcome}
              </Text>
            </View>
          ))
        )}

        <Text style={pdfStyles.footer} fixed>
          {labels.candidateFooter(brand.orgName, data.eventName, date)}
        </Text>
      </Page>
    </Document>
  );
}

export function GradingCertificatePdfDocument({
  brand,
  data,
  labels,
}: {
  brand: PdfBrand;
  data: GradingCertificateInput;
  labels: GradingPdfLabels;
}) {
  const date = formatDateUtc(data.date, labels.locale);
  return (
    <Document
      title={`${labels.certificateTitle} — ${data.eventName}`}
      author={brand.orgName}
    >
      {data.certificates.map((certificate, index) => (
        <Page
          key={`${certificate.studentName}-${index}`}
          size="A4"
          style={[
            pdfStyles.page,
            { fontFamily: labels.fontFamily, direction: labels.direction },
          ]}
        >
          <PdfBrandHeader brand={brand} />
          <View style={{ marginTop: 48, alignItems: "center" }}>
            <Text
              style={{
                fontSize: 24,
                fontWeight: "bold",
                marginBottom: 20,
                textAlign: "center",
              }}
            >
              {labels.certificateTitle}
            </Text>
            <Text
              style={{
                fontSize: 14,
                lineHeight: 1.6,
                textAlign: "center",
                marginBottom: 24,
              }}
            >
              {labels.certificateBody(
                certificate.studentName,
                certificate.beltName,
                data.disciplineName,
                data.eventName,
                date,
              )}
            </Text>
            {data.locationName ? (
              <Text style={pdfStyles.muted}>{data.locationName}</Text>
            ) : null}
            <View style={{ marginTop: 64, width: 220 }}>
              <View
                style={{
                  borderBottomWidth: 1,
                  borderBottomColor: "#18181b",
                  marginBottom: 6,
                }}
              />
              <Text style={{ textAlign: "center" }}>{labels.signature}</Text>
            </View>
          </View>
          <Text style={pdfStyles.footer} fixed>
            {labels.candidateFooter(brand.orgName, data.eventName, date)}
          </Text>
        </Page>
      ))}
    </Document>
  );
}
