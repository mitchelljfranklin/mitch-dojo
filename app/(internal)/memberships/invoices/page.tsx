import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Receipt, RotateCcw } from "lucide-react";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { SearchInput } from "@/components/search-input";
import { NewInvoiceSheet } from "./new-invoice-sheet";
import { InvoicesTable, type InvoiceRowView } from "./invoices-table";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { parseIdParam, parsePageParam } from "@/lib/query-params";
import {
  listInvoices,
  listActivePlansForSelection,
} from "@/lib/db/memberships";
import { listAssignableLocations } from "@/lib/db/locations";
import { listInvoiceableStudents } from "@/lib/db/students";
import { getMembershipsSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Memberships.invoices");
  return { title: translate("metaTitle") };
}

type InvoicesPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function InvoicesPage({
  searchParams,
}: InvoicesPageProps) {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.MEMBERSHIPS_EDIT);
  const { currency } = await getMembershipsSettings();
  const translate = await getTranslations("Memberships.invoices");
  const translateMemberships = await getTranslations("Memberships");

  const query = await searchParams;
  const statusFilter =
    query.status === "OPEN" ||
    query.status === "PAID" ||
    query.status === "VOID"
      ? query.status
      : undefined;
  const overdueOnly = query.status === "OVERDUE";
  const studentId = parseIdParam(query.studentId);
  const search = query.q?.trim() ?? "";
  const page = parsePageParam(query.page);

  const [invoiceStudents, invoicePlans, allLocations] = await Promise.all([
    canEdit ? listInvoiceableStudents() : Promise.resolve([]),
    canEdit ? listActivePlansForSelection() : Promise.resolve([]),
    listAssignableLocations(),
  ]);
  const invoiceLocations = allLocations.filter((location) => location.isActive);
  const requestedLocationId = parseIdParam(query.location);
  const locationFilter =
    requestedLocationId &&
    invoiceLocations.some((location) => location.id === requestedLocationId)
      ? requestedLocationId
      : undefined;

  const { rows, total } = await listInvoices(
    {
      status: overdueOnly ? undefined : statusFilter,
      overdueOnly,
      studentId,
      studentName: search,
      locationId: locationFilter,
    },
    page,
  );

  const rowsView: InvoiceRowView[] = rows.map((invoice) => ({
    id: invoice.id,
    number: invoice.number,
    studentId: invoice.student.id,
    studentName: `${invoice.student.firstName} ${invoice.student.lastName}`,
    locationName: invoice.location?.name ?? null,
    issueDate: invoice.issueDate.toISOString(),
    dueDate: invoice.dueDate.toISOString(),
    status: invoice.status,
    isOverdue: invoice.isOverdue,
    totalCents: invoice.financials.totalCents,
    balanceCents: invoice.financials.balanceCents,
  }));

  const hasFilters = Boolean(
    search || statusFilter || overdueOnly || studentId || locationFilter,
  );

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateMemberships("title"), href: "/memberships" },
          { label: translate("title") },
        ]}
      />
      {query.invoiceError ? (
        <FlashToast variant="error" message={query.invoiceError} />
      ) : null}
      <PageHeader
        icon={Receipt}
        title={translate("title")}
        description={translate("subtitle", { count: total })}
        actions={
          canEdit ? (
            <NewInvoiceSheet
              currency={currency}
              students={invoiceStudents}
              plans={invoicePlans}
              locations={invoiceLocations}
            />
          ) : undefined
        }
      />

      <FilterBar>
        <SearchInput
          placeholder={translate("filters.searchPlaceholder")}
          paramName="q"
        />
        <form className="flex flex-wrap items-center gap-3">
          {search ? <input type="hidden" name="q" value={search} /> : null}
          {studentId ? (
            <input type="hidden" name="studentId" value={studentId} />
          ) : null}
          <FilterField
            label={translate("filters.statusAria")}
            htmlFor="invoices-status"
            className="w-40"
          >
            <AutoSubmitSelect
              key={`status-${overdueOnly ? "OVERDUE" : (statusFilter ?? "ALL")}`}
              id="invoices-status"
              name="status"
              defaultValue={overdueOnly ? "OVERDUE" : (statusFilter ?? "ALL")}
              ariaLabel={translate("filters.statusAria")}
              options={[
                { value: "ALL", label: translate("filters.allStatuses") },
                { value: "OPEN", label: translate("filters.open") },
                { value: "OVERDUE", label: translate("filters.overdue") },
                { value: "PAID", label: translate("filters.paid") },
                { value: "VOID", label: translate("filters.void") },
              ]}
            />
          </FilterField>
          <FilterField
            label={translate("filters.locationAria")}
            htmlFor="invoices-location"
            className="w-44"
          >
            <AutoSubmitSelect
              key={`location-${locationFilter ?? "ALL"}`}
              id="invoices-location"
              name="location"
              defaultValue={locationFilter ?? "ALL"}
              ariaLabel={translate("filters.locationAria")}
              options={[
                { value: "ALL", label: translate("filters.allLocations") },
                ...invoiceLocations.map((location) => ({
                  value: location.id,
                  label: location.name,
                })),
              ]}
            />
          </FilterField>
        </form>
      </FilterBar>

      {rows.length === 0 ? (
        <EmptyState
          icon="invoices"
          title={hasFilters ? translate("empty") : translate("emptyFirst")}
          description=""
          compact
          action={
            hasFilters ? (
              <Button asChild size="sm" variant="outline">
                <Link href="/memberships/invoices" variant="unstyled">
                  <RotateCcw className="size-4" aria-hidden="true" />
                  {translate("filters.clear")}
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <SectionCard flush>
          <TableFrame embedded>
            <InvoicesTable
              rows={rowsView}
              currency={currency}
              canEdit={canEdit}
            />
          </TableFrame>
        </SectionCard>
      )}

      <Pagination page={page} pageSize={25} totalCount={total} />
    </div>
  );
}
