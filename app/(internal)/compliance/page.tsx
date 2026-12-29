import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  CheckCircle2,
  Download,
  FileText,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";

import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { FilterField } from "@/components/filter-bar";
import { FilterSearchBar } from "@/components/filter-search-bar";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link as UiLink } from "@/components/ui/link";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  filterComplianceMatrix,
  listComplianceMatrix,
} from "@/lib/db/agreements";
import { listAssignableLocations } from "@/lib/db/locations";
import { isAdult } from "@/lib/age";
import { parseComplianceStatusFilter } from "@/lib/schemas/compliance";
import {
  ComplianceMatrix,
  type ComplianceMatrixViewRow,
} from "./compliance-matrix";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Compliance");
  return { title: translate("metaTitle") };
}

export default async function CompliancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requirePermission(PERMISSIONS.STUDENTS_VIEW);
  const translate = await getTranslations("Compliance");
  const canEdit = hasPermission(user.permissions, PERMISSIONS.STUDENTS_EDIT);
  const query = normalizeSearchParams(await searchParams);
  const [matrix, locations] = await Promise.all([
    listComplianceMatrix(),
    listAssignableLocations(),
  ]);

  const searchTerm = (query.q ?? "").trim().slice(0, 100);
  const statusFilter = parseComplianceStatusFilter(query.status);
  const locationFilter = locations.some(
    (location) => location.id === query.locationId,
  )
    ? query.locationId
    : undefined;
  const documentFilter = matrix.documents.some(
    (document) => document.id === query.documentId,
  )
    ? query.documentId
    : undefined;
  const filtered = filterComplianceMatrix(matrix, {
    query: searchTerm,
    locationId: locationFilter,
    documentId: documentFilter,
    status: statusFilter,
  });
  const hasFilters =
    searchTerm.length > 0 ||
    Boolean(locationFilter) ||
    Boolean(documentFilter) ||
    statusFilter !== "all";

  const exportParams = new URLSearchParams();
  if (searchTerm) exportParams.set("q", searchTerm);
  if (locationFilter) exportParams.set("locationId", locationFilter);
  if (documentFilter) exportParams.set("documentId", documentFilter);
  if (statusFilter !== "all") exportParams.set("status", statusFilter);
  const exportQuery = exportParams.toString();
  const exportHref = `/api/compliance/export${exportQuery ? `?${exportQuery}` : ""}`;

  const now = new Date();
  const viewRows: ComplianceMatrixViewRow[] = filtered.rows.map((row) => ({
    studentId: row.studentId,
    firstName: row.firstName,
    lastName: row.lastName,
    status: row.status,
    guardianName: row.guardianName,
    isMinor: row.dateOfBirth ? !isAdult(row.dateOfBirth, now) : false,
    primaryLocationName: row.primaryLocationName,
    locationCount: row.locationNames.length,
    cells: row.cells.map((cell) => ({
      documentId: cell.documentId,
      state: cell.state,
      activeVersion: cell.activeVersion,
      signedVersion: cell.signedVersion,
      signedAt: cell.signedAt ? cell.signedAt.toISOString() : null,
      signedByName: cell.signedByName,
      method: cell.method,
    })),
    signedCount: row.signedCount,
    total: row.total,
    reSignCount: row.reSignCount,
    unsignedCount: row.unsignedCount,
    fullyCompliant: row.fullyCompliant,
  }));
  const viewDocuments = filtered.documents.map((document) => ({
    id: document.id,
    title: document.title,
    version: document.version,
  }));
  const matrixKey = `${searchTerm}|${locationFilter ?? ""}|${documentFilter ?? ""}|${statusFilter}`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={ShieldCheck}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          matrix.rows.length > 0 ? (
            <Button asChild variant="outline">
              <a href={exportHref} download>
                <Download aria-hidden="true" className="size-4" />
                {translate("actions.export")}
              </a>
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={translate("stats.compliant")}
          value={matrix.stats.compliantStudents}
          tone="success"
          note={translate("stats.compliantNote", {
            total: matrix.stats.totalStudents,
          })}
          icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("stats.reSign")}
          value={matrix.stats.reSignSignatures}
          tone="warning"
          note={translate("stats.reSignNote")}
          icon={<FileText aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("stats.unsigned")}
          value={matrix.stats.unsignedSignatures}
          tone="danger"
          note={translate("stats.unsignedNote")}
          icon={<FileText aria-hidden="true" className="size-4" />}
        />
      </div>

      {matrix.documents.length > 0 && matrix.rows.length > 0 ? (
        <form>
          <FilterSearchBar
            buttonLabel={translate("filters.filter")}
            search={
              <FilterField
                label={translate("filters.search")}
                htmlFor="compliance-search"
              >
                <Input
                  id="compliance-search"
                  name="q"
                  placeholder={translate("filters.searchPlaceholder")}
                  defaultValue={searchTerm}
                  className="w-56"
                />
              </FilterField>
            }
            trailing={
              <>
                <FilterField
                  label={translate("filters.location")}
                  htmlFor="compliance-location"
                >
                  <AutoSubmitSelect
                    name="locationId"
                    defaultValue={locationFilter ?? ""}
                    key={`location-${locationFilter ?? ""}`}
                    emptyOptionLabel={translate("filters.allLocations")}
                    id="compliance-location"
                    className="w-44"
                    ariaLabel={translate("filters.locationAria")}
                    options={locations.map((location) => ({
                      value: location.id,
                      label: location.name,
                    }))}
                  />
                </FilterField>
                <FilterField
                  label={translate("filters.document")}
                  htmlFor="compliance-document"
                >
                  <AutoSubmitSelect
                    name="documentId"
                    defaultValue={documentFilter ?? ""}
                    key={`document-${documentFilter ?? ""}`}
                    emptyOptionLabel={translate("filters.allDocuments")}
                    id="compliance-document"
                    className="w-48"
                    ariaLabel={translate("filters.documentAria")}
                    options={matrix.documents.map((document) => ({
                      value: document.id,
                      label: document.title,
                    }))}
                  />
                </FilterField>
                <FilterField
                  label={translate("filters.status")}
                  htmlFor="compliance-status"
                >
                  <AutoSubmitSelect
                    name="status"
                    defaultValue={statusFilter}
                    key={`status-${statusFilter}`}
                    id="compliance-status"
                    className="w-44"
                    ariaLabel={translate("filters.statusAria")}
                    options={[
                      { value: "all", label: translate("filters.statusAll") },
                      {
                        value: "outstanding",
                        label: translate("filters.statusOutstanding"),
                      },
                      {
                        value: "compliant",
                        label: translate("filters.statusCompliant"),
                      },
                      {
                        value: "re_sign",
                        label: translate("filters.statusReSign"),
                      },
                    ]}
                  />
                </FilterField>
                {hasFilters ? (
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/compliance">
                      <RotateCcw aria-hidden="true" className="size-4" />
                      {translate("filters.clear")}
                    </Link>
                  </Button>
                ) : null}
              </>
            }
          />
        </form>
      ) : null}

      <SectionCard
        title={translate("matrix.title")}
        description={translate("matrix.description", {
          students: filtered.rows.length,
          total: matrix.stats.totalStudents,
        })}
      >
        {matrix.documents.length === 0 ? (
          <EmptyState
            icon="compliance"
            title={translate("matrix.noDocuments")}
            description=""
            compact
          />
        ) : matrix.rows.length === 0 ? (
          <EmptyState
            icon="compliance"
            title={translate("matrix.noStudents")}
            description=""
            compact
          />
        ) : filtered.rows.length === 0 ? (
          <EmptyState
            icon="compliance"
            title={translate("matrix.emptyFiltered")}
            description=""
            compact
            action={
              <UiLink href="/compliance">{translate("filters.clear")}</UiLink>
            }
          />
        ) : (
          <ComplianceMatrix
            key={matrixKey}
            documents={viewDocuments}
            rows={viewRows}
            canEdit={canEdit}
          />
        )}
      </SectionCard>
    </div>
  );
}
