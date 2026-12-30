import NextLink from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Download, Receipt, RotateCcw } from "lucide-react";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import { PageHeader } from "@/components/page-header";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { InfoCallout } from "@/components/info-callout";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { SearchInput } from "@/components/search-input";
import { NewInvoiceSheet } from "./new-invoice-sheet";
import { InvoicesTable, type InvoiceRowView } from "./invoices-table";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  buildPageHref,
  getTotalPages,
  normalizeSearchParams,
  parseIdParam,
  parsePageParam,
} from "@/lib/query-params";
import {
  getInvoiceStatusCounts,
  getOverdueInvoiceBreakdown,
  listInvoices,
  listActivePlansForSelection,
} from "@/lib/db/memberships";
import { listAssignableLocations } from "@/lib/db/locations";
import { listInvoiceableStudents } from "@/lib/db/students";
import { getMembershipsSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Memberships.invoices");
  return { title: translate("metaTitle") };
}

const INVOICES_PAGE_SIZE = 25;

type InvoiceStatusKey = "ALL" | "OPEN" | "OVERDUE" | "PAID" | "VOID";

type InvoicesPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function InvoicesPage({
  searchParams,
}: InvoicesPageProps) {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.MEMBERSHIPS_EDIT);
  const canViewStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const membershipsSettings = await getMembershipsSettings();
  const { currency } = membershipsSettings;
  const translate = await getTranslations("Memberships.invoices");
  const translateMemberships = await getTranslations("Memberships");
  const formatter = await getFormatter();

  const query = normalizeSearchParams(await searchParams);
  const statusFilter =
    query.status === "OPEN" ||
    query.status === "PAID" ||
    query.status === "VOID"
      ? query.status
      : undefined;
  const overdueOnly = query.status === "OVERDUE";
  const studentId = parseIdParam(query.studentId);
  const search = (query.q ?? "").trim().slice(0, 120);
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

  const baseFilters = {
    studentId,
    studentName: search,
    locationId: locationFilter,
  };
  const [{ rows, total }, counts, overdue] = await Promise.all([
    listInvoices(
      {
        ...baseFilters,
        status: overdueOnly ? undefined : statusFilter,
        overdueOnly,
      },
      page,
      INVOICES_PAGE_SIZE,
    ),
    getInvoiceStatusCounts(baseFilters),
    getOverdueInvoiceBreakdown(baseFilters),
  ]);
  const totalPages = getTotalPages(total, INVOICES_PAGE_SIZE);
  if (page > totalPages) {
    redirect(buildPageHref("/memberships/invoices", query, totalPages));
  }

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
    recentPayments: invoice.payments.slice(0, 3).map((payment) => ({
      id: payment.id,
      amountCents: payment.amountCents,
      method: payment.method,
      reference: payment.reference,
      paidAtLabel: formatter.dateTime(payment.paidAt, {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
      recordedByName: payment.recordedBy?.name ?? null,
    })),
  }));

  const hasFilters = Boolean(
    search || statusFilter || overdueOnly || studentId || locationFilter,
  );

  const activeTab: InvoiceStatusKey = overdueOnly
    ? "OVERDUE"
    : (statusFilter ?? "ALL");

  function tabHref(status: InvoiceStatusKey): string {
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (studentId) params.set("studentId", studentId);
    if (locationFilter) params.set("location", locationFilter);
    if (status !== "ALL") params.set("status", status);
    const queryString = params.toString();
    return queryString
      ? `/memberships/invoices?${queryString}`
      : "/memberships/invoices";
  }

  const tabs: { key: InvoiceStatusKey; label: string; count: number }[] = [
    { key: "ALL", label: translate("tabs.all"), count: counts.all },
    { key: "OPEN", label: translate("filters.open"), count: counts.open },
    {
      key: "OVERDUE",
      label: translate("filters.overdue"),
      count: counts.overdue,
    },
    { key: "PAID", label: translate("filters.paid"), count: counts.paid },
    { key: "VOID", label: translate("filters.void"), count: counts.void },
  ];

  const exportParams = new URLSearchParams();
  if (overdueOnly) exportParams.set("status", "OVERDUE");
  else if (statusFilter) exportParams.set("status", statusFilter);
  if (search) exportParams.set("q", search);
  if (studentId) exportParams.set("studentId", studentId);
  if (locationFilter) exportParams.set("location", locationFilter);
  const exportQuery = exportParams.toString();
  const exportHref = `/api/memberships/invoices/export${exportQuery ? `?${exportQuery}` : ""}`;

  const overdueAmount = formatter.number(overdue.totalBalanceCents / 100, {
    style: "currency",
    currency,
  });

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
          <>
            <Button asChild variant="outline">
              <a href={exportHref} download>
                <Download aria-hidden="true" className="size-4" />
                {translate("exportCsv")}
              </a>
            </Button>
            {canEdit ? (
              <NewInvoiceSheet
                currency={currency}
                students={invoiceStudents}
                plans={invoicePlans}
                locations={invoiceLocations}
                invoiceDueDays={membershipsSettings.invoiceDueDays}
                taxRatePercent={membershipsSettings.taxRatePercent}
                taxLabel={membershipsSettings.taxLabel}
              />
            ) : null}
          </>
        }
      />

      {overdue.invoiceCount > 0 ? (
        <InfoCallout tone="warning" title={translate("overdue.title")}>
          <p>
            {translate("overdue.summary", {
              amount: overdueAmount,
              count: overdue.memberCount,
              days: overdue.oldestDaysOverdue,
            })}
          </p>
          {overdue.topOverdue.length > 0 ? (
            <p className="mt-1 text-xs">
              {translate("overdue.topLabel")}{" "}
              {overdue.topOverdue
                .map((item) =>
                  translate("overdue.item", {
                    student: item.studentName,
                    number: item.number,
                    days: item.daysOverdue,
                    amount: formatter.number(item.balanceCents / 100, {
                      style: "currency",
                      currency,
                    }),
                  }),
                )
                .join(", ")}
            </p>
          ) : null}
        </InfoCallout>
      ) : null}

      <nav
        aria-label={translate("tabs.aria")}
        className="border-border/60 flex flex-wrap items-center gap-1 border-b pb-2"
      >
        {tabs.map((tab) => {
          const isActive = tab.key === activeTab;
          return (
            <NextLink
              key={tab.key}
              href={tabHref(tab.key)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "focus-visible:ring-ring/50 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-2",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {tab.label}
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs tabular-nums",
                  isActive
                    ? "bg-primary-foreground/20"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {tab.count}
              </span>
            </NextLink>
          );
        })}
      </nav>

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
          {activeTab !== "ALL" ? (
            <input type="hidden" name="status" value={activeTab} />
          ) : null}
          <FilterField
            label={translate("filters.locationAria")}
            htmlFor="invoices-location"
            className="w-44"
          >
            <AutoSubmitSelect
              id="invoices-location"
              name="location"
              defaultValue={locationFilter ?? ""}
              emptyOptionLabel={translate("filters.allLocations")}
              ariaLabel={translate("filters.locationAria")}
              options={[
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
        <InvoicesTable
          rows={rowsView}
          currency={currency}
          canEdit={canEdit}
          canViewStudents={canViewStudents}
        />
      )}

      <Pagination
        page={page}
        pageSize={INVOICES_PAGE_SIZE}
        totalCount={total}
      />
    </div>
  );
}
