import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Ban, FileDown, Receipt, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { SectionCard } from "@/components/section-card";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import { RecordPaymentSheet } from "./record-payment-sheet";
import { invoiceStatusTintClass } from "../invoice-status";
import {
  deletePaymentAction,
  voidInvoiceAction,
} from "@/lib/actions/memberships";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getInvoiceDetail } from "@/lib/db/memberships";
import { getMembershipsSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Memberships.invoices.detail");
  return { title: translate("metaTitle") };
}

type InvoiceDetailPageProps = {
  params: Promise<{ invoiceId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: InvoiceDetailPageProps) {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.MEMBERSHIPS_EDIT);
  const { currency } = await getMembershipsSettings();
  const translate = await getTranslations("Memberships.invoices.detail");
  const translateInvoices = await getTranslations("Memberships.invoices");
  const translateMemberships = await getTranslations("Memberships");
  const formatter = await getFormatter();
  const formatMoney = (cents: number, displayCurrency = currency) =>
    formatter.number(cents / 100, {
      style: "currency",
      currency: displayCurrency,
    });
  const formatDate = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  const { invoiceId } = await params;
  const query = await searchParams;
  const invoice = await getInvoiceDetail(invoiceId);
  if (!invoice) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateMemberships("title"), href: "/memberships" },
          {
            label: translateInvoices("title"),
            href: "/memberships/invoices",
          },
          { label: `#${invoice.number}` },
        ]}
      />
      {query.invoiceError ? (
        <FlashToast variant="error" message={query.invoiceError} />
      ) : null}

      <PageHeader
        icon={Receipt}
        title={translate("title", { number: invoice.number })}
        meta={
          <>
            <Badge
              variant="secondary"
              className={cn(
                "text-xs",
                invoiceStatusTintClass(invoice.status, invoice.isOverdue),
              )}
            >
              {invoice.isOverdue
                ? translateInvoices("status.OVERDUE")
                : translateInvoices(`status.${invoice.status}`)}
            </Badge>
            <span className="text-muted-foreground text-sm">
              {translate("issued", {
                issued: formatDate(invoice.issueDate),
                due: formatDate(invoice.dueDate),
              })}
            </span>
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <a href={`/api/invoices/${invoice.id}/pdf`} download>
                <FileDown aria-hidden="true" className="size-4" />
                {translate("downloadPdf")}
              </a>
            </Button>
            {canEdit && invoice.status === "OPEN" ? (
              <RecordPaymentSheet
                currency={currency}
                invoiceId={invoice.id}
                invoiceNumber={invoice.number}
                balanceCents={invoice.financials.balanceCents}
              />
            ) : null}
            {canEdit && invoice.status === "OPEN" ? (
              <form
                id={`void-invoice-${invoice.id}`}
                action={voidInvoiceAction}
              >
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <ConfirmDialog
                  title={translate("voidTitle", { number: invoice.number })}
                  description={translate("voidDescription")}
                  confirmLabel={translate("voidConfirm")}
                  formId={`void-invoice-${invoice.id}`}
                >
                  <Button type="button" variant="outline">
                    <Ban aria-hidden="true" className="size-4" />
                    {translate("void")}
                  </Button>
                </ConfirmDialog>
              </form>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <SectionCard title={translate("lineItems")}>
            <div className="border-border/60 divide-border/60 divide-y rounded-lg border">
              {invoice.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 p-3 text-sm"
                >
                  <span className="min-w-0" dir="auto">
                    {item.description}
                  </span>
                  <span className="shrink-0 text-end tabular-nums">
                    {formatMoney(item.unitPriceCents * item.quantity, currency)}
                  </span>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title={translate("payments")}
            description={
              invoice.payments.length === 0
                ? undefined
                : translate("paymentsRecorded", {
                    count: invoice.payments.length,
                  })
            }
          >
            {invoice.payments.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {translate("noPayments")}
              </p>
            ) : (
              <div className="border-border/60 divide-border/60 divide-y rounded-lg border">
                {invoice.payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="font-medium tabular-nums">
                        {formatMoney(payment.amountCents, currency)}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {translateInvoices(`paymentMethod.${payment.method}`)} ·{" "}
                        {formatDate(payment.paidAt)}
                        {payment.recordedBy
                          ? ` · ${translate("by", { name: payment.recordedBy.name })}`
                          : ""}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {payment.reference ? (
                        <span className="text-muted-foreground max-w-56 truncate text-xs">
                          {translate("reference", {
                            reference: payment.reference,
                          })}
                        </span>
                      ) : null}
                      {canEdit && invoice.status !== "VOID" ? (
                        <form
                          id={`delete-payment-${payment.id}`}
                          action={deletePaymentAction}
                        >
                          <input
                            type="hidden"
                            name="paymentId"
                            value={payment.id}
                          />
                          <input
                            type="hidden"
                            name="invoiceId"
                            value={invoice.id}
                          />
                          <ConfirmDialog
                            title={translate("deleteTitle")}
                            description={translate("deleteDescription")}
                            confirmLabel={translate("delete")}
                            formId={`delete-payment-${payment.id}`}
                          >
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-destructive-text"
                            >
                              <Trash2 aria-hidden="true" className="size-4" />
                              {translate("delete")}
                            </Button>
                          </ConfirmDialog>
                        </form>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        <aside className="flex flex-col gap-4">
          <SectionCard title={translate("summary")}>
            <div className="flex flex-col gap-2 text-sm">
              {invoice.taxCents > 0 ? (
                <>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">
                      {translate("subtotal")}
                    </span>
                    <span className="tabular-nums">
                      {formatMoney(
                        invoice.financials.totalCents - invoice.taxCents,
                        currency,
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">
                      {invoice.taxLabel ?? translate("tax")}
                    </span>
                    <span className="tabular-nums">
                      {formatMoney(invoice.taxCents, currency)}
                    </span>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">
                  {translate("total")}
                </span>
                <span className="tabular-nums">
                  {formatMoney(invoice.financials.totalCents, currency)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">
                  {translate("paid")}
                </span>
                <span className="tabular-nums">
                  {formatMoney(invoice.financials.paidCents, currency)}
                </span>
              </div>
              <div className="flex justify-between gap-3 border-t pt-2 text-base font-semibold">
                <span>{translate("balance")}</span>
                <span className="tabular-nums">
                  {formatMoney(invoice.financials.balanceCents, currency)}
                </span>
              </div>
            </div>
          </SectionCard>

          <SectionCard title={translate("billedTo")}>
            <div className="flex flex-col gap-2 text-sm">
              <UiLink
                href={`/students/${invoice.student.id}`}
                className="font-medium"
                dir="auto"
              >
                {invoice.student.firstName} {invoice.student.lastName}
              </UiLink>
              {invoice.student.email ? (
                <span className="text-muted-foreground" dir="auto">
                  {invoice.student.email}
                </span>
              ) : null}
              {invoice.location ? (
                <span className="text-muted-foreground text-xs">
                  {translate("location", { name: invoice.location.name })}
                </span>
              ) : null}
              {invoice.enrollment ? (
                <span className="text-muted-foreground text-xs">
                  {translate("enrollment", {
                    plan: invoice.enrollment.plan.name,
                  })}
                </span>
              ) : null}
              {invoice.notes ? (
                <p
                  className="text-muted-foreground mt-2 text-sm whitespace-pre-wrap"
                  dir="auto"
                >
                  {invoice.notes}
                </p>
              ) : null}
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
