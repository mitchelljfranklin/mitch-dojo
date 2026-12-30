import { notFound } from "next/navigation";
import NextLink from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowUpRight, Ban, FileDown, Receipt, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { SectionCard } from "@/components/section-card";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import { InfoCallout } from "@/components/info-callout";
import { ProgressBar } from "@/components/progress-bar";
import { TableFrame } from "@/components/data-table-shell";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RecordPaymentSheet } from "./record-payment-sheet";
import {
  invoicePaymentProgressPercent,
  invoiceStatusTintClass,
} from "../invoice-status";
import { SendReminderButton } from "../send-reminder-button";
import {
  deletePaymentAction,
  voidInvoiceAction,
} from "@/lib/actions/memberships";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getInvoiceDetail, startOfToday } from "@/lib/db/memberships";
import { countOverdueDays } from "@/lib/db/membership-metrics";
import { getMembershipsSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

import { normalizeSearchParams } from "@/lib/query-params";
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
  const canViewStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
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
  const formatDateTime = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const { invoiceId } = await params;
  const query = normalizeSearchParams(await searchParams);
  const invoice = await getInvoiceDetail(invoiceId);
  if (!invoice) {
    notFound();
  }

  const { totalCents, paidCents, balanceCents } = invoice.financials;
  const progressPercent = invoicePaymentProgressPercent(totalCents, paidCents);
  const overdueDays = invoice.isOverdue
    ? countOverdueDays(invoice.dueDate, startOfToday())
    : 0;
  const canRecordPayment =
    canEdit && invoice.status === "OPEN" && balanceCents > 0;

  let nextActionText: string;
  if (invoice.status === "PAID") {
    nextActionText = translate("nextAction.paid");
  } else if (invoice.status === "VOID") {
    nextActionText = translate("nextAction.void");
  } else if (invoice.isOverdue) {
    nextActionText = translate("nextAction.overdue", {
      days: overdueDays,
      amount: formatMoney(balanceCents),
    });
  } else {
    nextActionText = translate("nextAction.dueSoon", {
      date: formatDate(invoice.dueDate),
    });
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
      />

      {invoice.status === "PAID" ? (
        <InfoCallout tone="neutral" title={translate("banner.paidTitle")}>
          {translate("banner.paidBody")}
        </InfoCallout>
      ) : null}
      {invoice.status === "VOID" ? (
        <InfoCallout tone="neutral" title={translate("banner.voidTitle")}>
          {translate("banner.voidBody")}
        </InfoCallout>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <SectionCard title={translate("billedTo")}>
            <div className="flex flex-col gap-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {canViewStudents ? (
                  <UiLink
                    href={`/students/${invoice.student.id}`}
                    className="font-medium"
                    dir="auto"
                  >
                    {invoice.student.firstName} {invoice.student.lastName}
                  </UiLink>
                ) : (
                  <span className="font-medium" dir="auto">
                    {invoice.student.firstName} {invoice.student.lastName}
                  </span>
                )}
                <span className="text-muted-foreground font-mono text-xs">
                  #{invoice.number}
                </span>
              </div>
              {canViewStudents && invoice.student.email ? (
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

          <SectionCard title={translate("lineItems")} flush>
            <TableFrame embedded>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{translate("description")}</TableHead>
                    <TableHead className="text-end">
                      {translate("qty")}
                    </TableHead>
                    <TableHead className="text-end">
                      {translate("unitPrice")}
                    </TableHead>
                    <TableHead className="text-end">
                      {translate("amount")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoice.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="min-w-0" dir="auto">
                        {item.description}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {item.quantity}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {formatMoney(item.unitPriceCents, currency)}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {formatMoney(
                          item.unitPriceCents * item.quantity,
                          currency,
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableFrame>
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
                        {translate("recordedAt", {
                          date: formatDateTime(payment.createdAt),
                        })}
                        {payment.recordedBy
                          ? ` · ${translate("by", { name: payment.recordedBy.name })}`
                          : ""}
                      </span>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {translate("paid")} {formatDate(payment.paidAt)}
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

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
          <SectionCard title={translate("summary")}>
            <div className="flex flex-col gap-4">
              <div>
                <div className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("balanceDue")}
                </div>
                <div className="text-3xl font-semibold tabular-nums">
                  {formatMoney(balanceCents, currency)}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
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
                  <span className="text-muted-foreground tabular-nums">
                    {translate("dueDate")}: {formatDate(invoice.dueDate)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <ProgressBar
                  value={progressPercent}
                  tone={invoice.status === "PAID" ? "success" : "accent"}
                  label={translate("paymentProgress", {
                    paid: formatMoney(paidCents, currency),
                    total: formatMoney(totalCents, currency),
                  })}
                />
                <p className="text-muted-foreground text-xs tabular-nums">
                  {translate("paymentProgress", {
                    paid: formatMoney(paidCents, currency),
                    total: formatMoney(totalCents, currency),
                  })}
                </p>
              </div>

              <div className="flex flex-col gap-2 border-t pt-3 text-sm">
                {invoice.taxCents > 0 ? (
                  <>
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">
                        {translate("subtotal")}
                      </span>
                      <span className="tabular-nums">
                        {formatMoney(totalCents - invoice.taxCents, currency)}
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
                    {formatMoney(totalCents, currency)}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">
                    {translate("paid")}
                  </span>
                  <span className="tabular-nums">
                    {formatMoney(paidCents, currency)}
                  </span>
                </div>
                <div className="flex justify-between gap-3 border-t pt-2 text-base font-semibold">
                  <span>{translate("balance")}</span>
                  <span className="tabular-nums">
                    {formatMoney(balanceCents, currency)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {canRecordPayment ? (
                  <RecordPaymentSheet
                    currency={currency}
                    invoiceId={invoice.id}
                    invoiceNumber={invoice.number}
                    balanceCents={balanceCents}
                    totalCents={totalCents}
                    paidCents={paidCents}
                    recentPayments={invoice.payments
                      .slice(0, 3)
                      .map((payment) => ({
                        id: payment.id,
                        amountCents: payment.amountCents,
                        method: payment.method,
                        reference: payment.reference,
                        paidAtLabel: formatDate(payment.paidAt),
                        recordedByName: payment.recordedBy?.name ?? null,
                      }))}
                    triggerClassName="w-full"
                  />
                ) : null}
                {canRecordPayment ? (
                  <SendReminderButton
                    invoiceId={invoice.id}
                    variant="outline"
                    className="w-full"
                    fullWidth
                  />
                ) : null}
                <Button asChild variant="outline" className="w-full">
                  <a href={`/api/invoices/${invoice.id}/pdf`} download>
                    <FileDown aria-hidden="true" className="size-4" />
                    {translate("downloadPdf")}
                  </a>
                </Button>
                {canEdit && invoice.status === "OPEN" ? (
                  <form
                    id={`void-invoice-${invoice.id}`}
                    action={voidInvoiceAction}
                  >
                    <input type="hidden" name="invoiceId" value={invoice.id} />
                    <ConfirmDialog
                      title={translate("voidTitle", {
                        number: invoice.number,
                      })}
                      description={translate("voidDescription")}
                      confirmLabel={translate("voidConfirm")}
                      formId={`void-invoice-${invoice.id}`}
                    >
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                      >
                        <Ban aria-hidden="true" className="size-4" />
                        {translate("void")}
                      </Button>
                    </ConfirmDialog>
                  </form>
                ) : null}
              </div>
            </div>
          </SectionCard>

          <InfoCallout
            tone={
              invoice.isOverdue
                ? "warning"
                : invoice.status === "OPEN"
                  ? "info"
                  : "neutral"
            }
            title={translate("nextAction.title")}
          >
            {nextActionText}
          </InfoCallout>

          <SectionCard title={translate("details")}>
            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{translate("status")}</dt>
                <dd>
                  {invoice.isOverdue
                    ? translateInvoices("status.OVERDUE")
                    : translateInvoices(`status.${invoice.status}`)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translate("dueDate")}
                </dt>
                <dd className="tabular-nums">{formatDate(invoice.dueDate)}</dd>
              </div>
              {invoice.enrollment ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translate("enrollmentLabel")}
                  </dt>
                  <dd className="text-end" dir="auto">
                    {invoice.enrollment.plan.name}
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translate("createdBy")}
                </dt>
                <dd className="text-end" dir="auto">
                  {invoice.createdBy?.name ?? translate("createdBySystem")}
                </dd>
              </div>
            </dl>
            {canViewStudents ? (
              <div className="mt-4">
                <Button asChild variant="outline" size="sm">
                  <NextLink href={`/students/${invoice.student.id}`}>
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                    {translate("openStudent")}
                  </NextLink>
                </Button>
              </div>
            ) : null}
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
