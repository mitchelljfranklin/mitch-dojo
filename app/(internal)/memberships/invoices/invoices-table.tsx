"use client";

import { useCallback, useEffect, useState } from "react";
import { useActionState } from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, CreditCard, ExternalLink, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Link as UiLink } from "@/components/ui/link";
import { FormField } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import {
  type MembershipActionState,
  recordBulkPaymentsAction,
} from "@/lib/actions/memberships";
import { PAYMENT_METHODS } from "@/lib/schemas/membership";
import { cn } from "@/lib/utils";

import { invoiceStatusTintClass } from "./invoice-status";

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
}: {
  rows: InvoiceRowView[];
  currency: string;
  canEdit: boolean;
}) {
  const translate = useTranslations("Memberships.invoices");
  const formatter = useFormatter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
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

  const selectableIds = rows.filter(isSelectable).map((row) => row.id);
  const allSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));

  function toggleAll(checked: boolean) {
    setSelected(checked ? new Set(selectableIds) : new Set());
  }

  function toggleOne(id: string, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {canEdit && selected.size > 0 ? (
        <div className="bg-muted/50 mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
          <span className="text-sm font-medium">
            {translate("selected", { count: selected.size })}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelected(new Set())}
            >
              <X aria-hidden="true" className="size-4" />
              {translate("clear")}
            </Button>
            <Button
              ref={sheetTriggerRef}
              size="sm"
              onClick={() => setSheetOpen(true)}
            >
              <CreditCard aria-hidden="true" className="size-4" />
              {translate("recordPayment")}
            </Button>
          </div>
        </div>
      ) : null}

      <Table>
        <TableHeader>
          <TableRow>
            {canEdit ? (
              <TableHead className="w-10">
                <Checkbox
                  aria-label={translate("table.selectAll")}
                  checked={allSelected}
                  onCheckedChange={(checked) => toggleAll(checked === true)}
                  disabled={selectableIds.length === 0}
                />
              </TableHead>
            ) : null}
            <TableHead className="w-20">{translate("table.number")}</TableHead>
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
            <TableHead>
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
                <UiLink href={`/students/${row.studentId}`} dir="auto">
                  {row.studentName}
                </UiLink>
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
                {formatMoney(row.balanceCents, currency)}
              </TableCell>
              <TableCell className="text-end">
                <Button asChild variant="ghost" size="sm">
                  <Link href={`/memberships/invoices/${row.id}`}>
                    <ExternalLink aria-hidden="true" className="size-4" />
                    {translate("table.open")}
                  </Link>
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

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
            key={`${sheetOpen ? "open" : "closed"}:${[...selected].sort().join(",")}`}
            selectedIds={[...selected]}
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
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(recordBulkPaymentsAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;

  useEffect(() => {
    if (saved) onSuccess();
  }, [saved, onSuccess]);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      {selectedIds.map((id) => (
        <input key={id} type="hidden" name="invoiceIds" value={id} />
      ))}
      <FormField label={translate("bulk.method")} htmlFor="bulk-method">
        {(controlProps) => (
          <Select name="method" defaultValue="CASH">
            <SelectTrigger {...controlProps}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAYMENT_METHODS.map((method) => (
                <SelectItem key={method} value={method}>
                  {translate(`paymentMethod.${method}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <FormField label={translate("bulk.date")} htmlFor="bulk-paidAt">
        <Input
          id="bulk-paidAt"
          name="paidAt"
          type="date"
          required
          defaultValue={todayIsoDate()}
        />
      </FormField>
      <FormField label={translate("bulk.reference")} htmlFor="bulk-reference">
        <Input
          id="bulk-reference"
          name="reference"
          dir="auto"
          maxLength={120}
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
        <Button type="button" variant="outline" onClick={onCancel}>
          <X aria-hidden="true" className="size-4" />
          {translate("bulk.cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}
