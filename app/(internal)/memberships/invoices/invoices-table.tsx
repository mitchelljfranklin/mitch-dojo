"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useActionState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileDown,
  Send,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Link as UiLink } from "@/components/ui/link";
import { FormField } from "@/components/ui/form-field";
import { PaymentMethodField } from "@/components/payment-method-field";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SectionCard } from "@/components/section-card";
import { TableFrame } from "@/components/data-table-shell";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import {
  type MembershipActionState,
  recordBulkPaymentsAction,
  sendInvoiceReminderBulkAction,
} from "@/lib/actions/memberships";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/schemas/membership";
import { cn } from "@/lib/utils";

import {
  RecordPaymentSheet,
  type RecentPaymentView,
} from "./[invoiceId]/record-payment-sheet";
import {
  pruneInvoiceSelection,
  toggleInvoiceSelection,
} from "./invoice-selection";
import { invoiceStatusTintClass } from "./invoice-status";
import { SendReminderButton } from "./send-reminder-button";

export type InvoiceRowView = {
  id: string;
  number: number;
  studentId: string;
  studentName: string;
  locationName: string | null;
  issueDate: string;
  dueDate: string;
  status: string;
  isOverdue: boolean;
  totalCents: number;
  balanceCents: number;
  recentPayments?: RecentPaymentView[];
};

function todayIsoDate(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .slice(0, 10);
}

function isSelectable(row: InvoiceRowView): boolean {
  return row.status === "OPEN" && row.balanceCents > 0;
}

export function InvoicesTable({
  rows,
  currency,
  canEdit,
  canViewStudents,
}: {
  rows: InvoiceRowView[];
  currency: string;
  canEdit: boolean;
  canViewStudents: boolean;
}) {
  const translate = useTranslations("Memberships.invoices");
  const formatter = useFormatter();
  const selectableIds = useMemo(
    () => rows.filter(isSelectable).map((row) => row.id),
    [rows],
  );
  const selectableKey = selectableIds.join("\u0000");
  const [selectionKey, setSelectionKey] = useState(selectableKey);
  const [selectedState, setSelected] = useState<Set<string>>(new Set());
  const [bulkSucceeded, setBulkSucceeded] = useState(false);
  const markBulkSucceeded = useCallback(() => setBulkSucceeded(true), []);
  const {
    open: sheetOpen,
    setOpen: setSheetOpen,
    close: closeSheet,
    onOpenChange: onSheetOpenChange,
    triggerRef: sheetTriggerRef,
  } = useActionSheet();

  const formatDate = (value: string) =>
    formatter.dateTime(new Date(value), {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const formatMoney = (cents: number, displayCurrency = currency) =>
    formatter.number(cents / 100, {
      style: "currency",
      currency: displayCurrency,
    });

  // Reconcile the stored selection whenever the visible selectable rows
  // change (pagination, filters, paid/void refreshes), so hidden ids are
  // pruned immediately and cannot come back when returning to a page/filter.
  if (selectionKey !== selectableKey) {
    setSelectionKey(selectableKey);
    setSelected((previous) => {
      const pruned = pruneInvoiceSelection(previous, selectableIds);
      return pruned.size === previous.size ? previous : pruned;
    });
  }

  // Derive the visible selection from the current rows so pagination, filter
  // changes, and paid/void refreshes never leave invisible invoices selected.
  const selected = pruneInvoiceSelection(selectedState, selectableIds);
  const allSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const someSelected = selected.size > 0 && !allSelected;
  const selectedIds = [...selected].sort();

  function toggleAll(checked: boolean) {
    setSelected(checked ? new Set(selectableIds) : new Set());
  }

  function toggleOne(id: string, checked: boolean) {
    setSelected((previous) =>
      toggleInvoiceSelection(previous, selectableIds, id, checked),
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {canEdit && selected.size > 0 ? (
        <div className="bg-card/95 border-primary/40 sticky top-[calc(var(--app-header-height)+0.5rem)] z-[9] flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 shadow-sm backdrop-blur">
          <span className="text-sm font-medium" aria-live="polite">
            {translate("selected", { count: selected.size })}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              ref={sheetTriggerRef}
              size="sm"
              onClick={() => setSheetOpen(true)}
            >
              <CreditCard aria-hidden="true" className="size-4" />
              {translate("recordPayment")}
            </Button>
            <BulkReminderForm
              key={`bulk-reminder-${selectedIds.join(",")}`}
              selectedIds={selectedIds}
              onSent={() => setSelected(new Set())}
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelected(new Set())}
            >
              <X aria-hidden="true" className="size-4" />
              {translate("clear")}
            </Button>
          </div>
        </div>
      ) : null}

      <SectionCard flush>
        <TableFrame embedded>
          <Table>
            <TableHeader>
              <TableRow>
                {canEdit ? (
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label={translate("table.selectAll")}
                      checked={
                        allSelected
                          ? true
                          : someSelected
                            ? "indeterminate"
                            : false
                      }
                      onCheckedChange={(checked) => toggleAll(checked === true)}
                      disabled={selectableIds.length === 0}
                    />
                  </TableHead>
                ) : null}
                <TableHead className="w-20">
                  {translate("table.number")}
                </TableHead>
                <TableHead>{translate("table.student")}</TableHead>
                <TableHead className="hidden lg:table-cell">
                  {translate("table.issued")}
                </TableHead>
                <TableHead className="hidden md:table-cell">
                  {translate("table.due")}
                </TableHead>
                <TableHead>{translate("table.status")}</TableHead>
                <TableHead className="hidden text-end lg:table-cell">
                  {translate("table.total")}
                </TableHead>
                <TableHead className="text-end">
                  {translate("table.balance")}
                </TableHead>
                <TableHead className="text-end">
                  <span className="sr-only">{translate("table.actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  {canEdit ? (
                    <TableCell>
                      {isSelectable(row) ? (
                        <Checkbox
                          aria-label={translate("table.selectInvoice", {
                            number: row.number,
                          })}
                          checked={selected.has(row.id)}
                          onCheckedChange={(checked) =>
                            toggleOne(row.id, checked === true)
                          }
                        />
                      ) : null}
                    </TableCell>
                  ) : null}
                  <TableCell className="font-mono text-xs">
                    <UiLink href={`/memberships/invoices/${row.id}`}>
                      #{row.number}
                    </UiLink>
                  </TableCell>
                  <TableCell>
                    {canViewStudents ? (
                      <UiLink href={`/students/${row.studentId}`} dir="auto">
                        {row.studentName}
                      </UiLink>
                    ) : (
                      <span dir="auto">{row.studentName}</span>
                    )}
                    {row.locationName ? (
                      <span className="text-muted-foreground ms-2 text-xs">
                        {row.locationName}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden tabular-nums lg:table-cell">
                    {formatDate(row.issueDate)}
                  </TableCell>
                  <TableCell className="hidden tabular-nums md:table-cell">
                    {formatDate(row.dueDate)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={cn(
                        "text-xs",
                        invoiceStatusTintClass(row.status, row.isOverdue),
                      )}
                    >
                      {row.isOverdue
                        ? translate("status.OVERDUE")
                        : translate(`status.${row.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden text-end tabular-nums lg:table-cell">
                    {formatMoney(row.totalCents, currency)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    <span
                      className={cn(
                        row.isOverdue && "text-destructive-text font-semibold",
                      )}
                    >
                      {formatMoney(row.balanceCents, currency)}
                    </span>
                  </TableCell>
                  <TableCell className="text-end">
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      {canEdit && isSelectable(row) ? (
                        <RecordPaymentSheet
                          currency={currency}
                          invoiceId={row.id}
                          invoiceNumber={row.number}
                          balanceCents={row.balanceCents}
                          totalCents={row.totalCents}
                          paidCents={Math.max(
                            0,
                            row.totalCents - row.balanceCents,
                          )}
                          recentPayments={row.recentPayments}
                          triggerVariant="ghost"
                          triggerSize="sm"
                          triggerClassName="h-8 px-2 text-xs"
                        />
                      ) : null}
                      {canEdit && isSelectable(row) ? (
                        <SendReminderButton
                          invoiceId={row.id}
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-xs"
                        />
                      ) : null}
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-xs"
                      >
                        <a href={`/api/invoices/${row.id}/pdf`} download>
                          <FileDown aria-hidden="true" className="size-4" />
                          {translate("table.pdf")}
                        </a>
                      </Button>
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-xs"
                      >
                        <Link href={`/memberships/invoices/${row.id}`}>
                          <ExternalLink aria-hidden="true" className="size-4" />
                          {translate("table.open")}
                        </Link>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableFrame>
      </SectionCard>

      <Sheet
        open={sheetOpen}
        onOpenChange={(next) => {
          if (!next) {
            if (bulkSucceeded) setSelected(new Set());
            setBulkSucceeded(false);
          }
          onSheetOpenChange(next);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{translate("bulk.title")}</SheetTitle>
            <SheetDescription>{translate("bulk.description")}</SheetDescription>
          </SheetHeader>
          <BulkPaymentForm
            key={`${sheetOpen ? "open" : "closed"}:${selectedIds.join(",")}`}
            selectedIds={selectedIds}
            onSuccess={markBulkSucceeded}
            onDone={() => {
              setSelected(new Set());
              setBulkSucceeded(false);
              closeSheet();
            }}
            onCancel={closeSheet}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}

function BulkReminderForm({
  selectedIds,
  onSent,
}: {
  selectedIds: string[];
  onSent: () => void;
}) {
  const translate = useTranslations("Memberships.invoices");
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(sendInvoiceReminderBulkAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;

  useEffect(() => {
    if (saved) onSent();
  }, [saved, onSent]);

  const formId = `bulk-reminder-${selectedIds[0] ?? "empty"}`;
  return (
    <ActionForm action={formAction} id={formId}>
      {selectedIds.map((id) => (
        <input key={id} type="hidden" name="invoiceIds" value={id} />
      ))}
      <ConfirmDialog
        title={translate("bulk.confirmTitle")}
        description={translate("bulk.confirmDescription", {
          count: selectedIds.length,
        })}
        confirmLabel={translate("bulk.sendReminder")}
        variant="default"
        formId={formId}
      >
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending || selectedIds.length === 0}
        >
          <Send aria-hidden="true" className="size-4" />
          {isPending
            ? translate("bulk.sending")
            : translate("bulk.sendReminder")}
        </Button>
      </ConfirmDialog>
    </ActionForm>
  );
}

function BulkPaymentForm({
  selectedIds,
  onSuccess,
  onDone,
  onCancel,
}: {
  selectedIds: string[];
  onSuccess: () => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const translate = useTranslations("Memberships.invoices");
  const router = useRouter();
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(recordBulkPaymentsAction, undefined);
  useActionFeedback(state, { refresh: false });
  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onCancel, isPending);
  const savedRef = useRef(false);
  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);
  useEffect(
    () => () => {
      if (savedRef.current) router.refresh();
    },
    [router],
  );
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const bankTransfer = method === "BANK_TRANSFER";

  useEffect(() => {
    if (saved) onSuccess();
  }, [saved, onSuccess]);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      {selectedIds.map((id) => (
        <input key={id} type="hidden" name="invoiceIds" value={id} />
      ))}
      <PaymentMethodField
        name="method"
        legend={translate("bulk.method")}
        value={method}
        options={PAYMENT_METHODS}
        labels={{
          CASH: translate("paymentMethod.CASH"),
          BANK_TRANSFER: translate("paymentMethod.BANK_TRANSFER"),
          CARD_TERMINAL: translate("paymentMethod.CARD_TERMINAL"),
          OTHER: translate("paymentMethod.OTHER"),
        }}
        onChange={setMethod}
        idPrefix="bulk-method"
      />
      <FormField label={translate("bulk.date")} htmlFor="bulk-paidAt">
        <Input
          id="bulk-paidAt"
          name="paidAt"
          type="date"
          required
          defaultValue={todayIsoDate()}
        />
      </FormField>
      <FormField
        label={
          bankTransfer
            ? translate("bulk.referenceRequiredLabel")
            : translate("bulk.reference")
        }
        htmlFor="bulk-reference"
        helpText={
          bankTransfer ? translate("bulk.referenceBankHelp") : undefined
        }
      >
        <Input
          id="bulk-reference"
          name="reference"
          dir="auto"
          required={bankTransfer}
          maxLength={120}
          placeholder={
            bankTransfer
              ? translate("bulk.referenceBankPlaceholder")
              : translate("bulk.referencePlaceholder")
          }
        />
      </FormField>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {saved && state && "message" in state ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <SheetFooter className="px-0">
        {saved ? (
          <Button type="button" onClick={onDone}>
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {translate("bulk.done")}
          </Button>
        ) : (
          <SubmitButton
            type="submit"
            pending={isPending}
            disabled={isPending || selectedIds.length === 0}
            icon={<CreditCard aria-hidden="true" className="size-4" />}
          >
            {isPending
              ? translate("bulk.recording")
              : translate("bulk.record", { count: selectedIds.length })}
          </SubmitButton>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translate("bulk.cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}
