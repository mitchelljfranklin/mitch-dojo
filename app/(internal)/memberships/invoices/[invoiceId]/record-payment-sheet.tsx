"use client";

import { useActionState, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, CreditCard, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { InfoCallout } from "@/components/info-callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  recordPaymentAction,
  type MembershipActionState,
} from "@/lib/actions/memberships";
import { PAYMENT_METHODS, priceInputSchema } from "@/lib/schemas/membership";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";

export type RecentPaymentView = {
  id: string;
  amountCents: number;
  method: string;
  reference: string | null;
  paidAtLabel: string;
  recordedByName: string | null;
};

type RecordPaymentSheetProps = {
  currency: string;
  invoiceId: string;
  invoiceNumber: number;
  balanceCents: number;
  totalCents?: number;
  paidCents?: number;
  studentName?: string;
  recentPayments?: RecentPaymentView[];
  triggerVariant?: React.ComponentProps<typeof Button>["variant"];
  triggerSize?: React.ComponentProps<typeof Button>["size"];
  triggerClassName?: string;
};

function todayIsoDate(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .slice(0, 10);
}

function RecordPaymentForm({
  currency,
  invoiceId,
  invoiceNumber,
  balanceCents,
  totalCents,
  paidCents,
  studentName,
  recentPayments,
  onClose,
}: Pick<
  RecordPaymentSheetProps,
  | "currency"
  | "invoiceId"
  | "invoiceNumber"
  | "balanceCents"
  | "totalCents"
  | "paidCents"
  | "studentName"
  | "recentPayments"
> & { onClose: () => void }) {
  const translate = useTranslations("Memberships.invoices.record");
  const translateInvoices = useTranslations("Memberships.invoices");
  const formatter = useFormatter();
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(recordPaymentAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const amountInputRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState((balanceCents / 100).toFixed(2));
  const [quickChoice, setQuickChoice] = useState<"full" | "half" | "other">(
    "full",
  );
  const [method, setMethod] = useState("CASH");

  const formatMoney = (cents: number) => {
    try {
      return formatter.number(cents / 100, {
        style: "currency",
        currency,
      });
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency}`;
    }
  };
  const total = totalCents ?? balanceCents + (paidCents ?? 0);
  const paid = paidCents ?? Math.max(0, total - balanceCents);
  const parsedAmount = priceInputSchema.safeParse(amount);
  const amountCents = parsedAmount.success ? parsedAmount.data : null;
  const exceedsBalance = amountCents !== null && amountCents > balanceCents;
  const amountError =
    amount.trim().length === 0
      ? translate("amountRequired")
      : parsedAmount.success
        ? exceedsBalance
          ? translate("exceeds")
          : parsedAmount.data <= 0
            ? translate("amountInvalid")
            : undefined
        : translate("amountInvalid");
  const afterBalance =
    amountCents !== null && amountCents > 0 && !exceedsBalance
      ? Math.max(0, balanceCents - amountCents)
      : balanceCents;
  const afterPaid =
    amountCents !== null && amountCents > 0 && !exceedsBalance
      ? amountCents >= balanceCents
      : false;
  const halfCents = Math.floor(balanceCents / 2);

  const chooseBalance = () => {
    setAmount((balanceCents / 100).toFixed(2));
    setQuickChoice("full");
  };
  const chooseHalf = () => {
    if (halfCents <= 0) return;
    setAmount((halfCents / 100).toFixed(2));
    setQuickChoice("half");
  };
  const chooseOther = () => {
    setQuickChoice("other");
    amountInputRef.current?.focus();
    amountInputRef.current?.select();
  };
  const submitLabel =
    amountCents !== null && amountCents > 0 && !exceedsBalance
      ? translate("submitAmount", { amount: formatMoney(amountCents) })
      : translate("record");

  return (
    <ActionForm
      action={formAction}
      className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
    >
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-xl border p-2">
          <p className="text-muted-foreground text-xs">{translate("total")}</p>
          <p className="font-semibold tabular-nums">{formatMoney(total)}</p>
        </div>
        <div className="rounded-xl border p-2">
          <p className="text-muted-foreground text-xs">{translate("paid")}</p>
          <p className="font-semibold tabular-nums">{formatMoney(paid)}</p>
        </div>
        <div className="rounded-xl border p-2">
          <p className="text-muted-foreground text-xs">
            {translate("balanceLabel")}
          </p>
          <p className="font-semibold tabular-nums">
            {formatMoney(balanceCents)}
          </p>
        </div>
      </div>
      <p className="text-muted-foreground -mt-2 text-xs">
        {translate("headerLine", {
          number: invoiceNumber,
          total: formatMoney(total),
          paid: formatMoney(paid),
          ...(studentName ? { student: studentName } : {}),
        })}
      </p>
      <FormField
        label={translate("amount", { currency })}
        htmlFor="payment-amount"
        error={amountError}
      >
        <Input
          ref={amountInputRef}
          id="payment-amount"
          name="amount"
          required
          inputMode="decimal"
          value={amount}
          aria-invalid={amountError ? true : undefined}
          onChange={(event) => {
            setAmount(event.target.value);
            setQuickChoice("other");
          }}
        />
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={quickChoice === "full" ? "default" : "outline"}
          onClick={chooseBalance}
        >
          {translate("quickFull", { amount: formatMoney(balanceCents) })}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={quickChoice === "half" ? "default" : "outline"}
          disabled={halfCents <= 0}
          onClick={chooseHalf}
        >
          {translate("quickHalf", { amount: formatMoney(halfCents) })}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={quickChoice === "other" ? "default" : "outline"}
          onClick={chooseOther}
        >
          {translate("quickOther")}
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("method")} htmlFor="payment-method">
          {(controlProps) => (
            <Select name="method" value={method} onValueChange={setMethod}>
              <SelectTrigger {...controlProps}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((paymentMethod) => (
                  <SelectItem key={paymentMethod} value={paymentMethod}>
                    {translateInvoices(`paymentMethod.${paymentMethod}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField label={translate("date")} htmlFor="payment-date">
          <Input
            id="payment-date"
            name="paidAt"
            type="date"
            required
            defaultValue={todayIsoDate()}
          />
        </FormField>
      </div>
      <FormField
        label={
          method === "BANK_TRANSFER"
            ? translate("referenceRequiredLabel")
            : translate("reference")
        }
        htmlFor="payment-reference"
        helpText={
          method === "BANK_TRANSFER"
            ? translate("referenceBankHelp")
            : undefined
        }
      >
        <Input
          id="payment-reference"
          name="reference"
          dir="auto"
          required={method === "BANK_TRANSFER"}
          maxLength={120}
          placeholder={
            method === "BANK_TRANSFER"
              ? translate("referenceBankPlaceholder")
              : translate("referencePlaceholder")
          }
        />
      </FormField>

      <InfoCallout
        tone={afterPaid ? "info" : "neutral"}
        title={translate("afterPaymentTitle")}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="tabular-nums">
            {translate("afterBalance", {
              amount: formatMoney(afterBalance),
            })}
          </span>
          <Badge
            variant="secondary"
            className={
              afterPaid
                ? "bg-success/10 text-success-text"
                : "bg-info/10 text-info-text"
            }
          >
            {afterPaid
              ? translateInvoices("status.PAID")
              : translateInvoices("status.OPEN")}
          </Badge>
        </div>
        <p className="mt-1 text-xs">{translate("afterStatusHint")}</p>
      </InfoCallout>

      {recentPayments && recentPayments.length > 0 ? (
        <div className="rounded-xl border p-3 text-sm">
          <h3 className="mb-2 font-medium">{translate("recentPayments")}</h3>
          <ul className="divide-y">
            {recentPayments.map((payment) => (
              <li key={payment.id} className="py-1.5 first:pt-0 last:pb-0">
                <p className="font-medium tabular-nums">
                  {formatMoney(payment.amountCents)} ·{" "}
                  {translateInvoices(`paymentMethod.${payment.method}`)}
                </p>
                <p className="text-muted-foreground text-xs">
                  {[
                    payment.reference,
                    payment.paidAtLabel,
                    payment.recordedByName,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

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
      <div className="bg-background sticky bottom-0 mt-auto flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
        {saved ? (
          <Button type="button" onClick={onClose}>
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {translate("done")}
          </Button>
        ) : (
          <SubmitButton
            type="submit"
            pending={isPending}
            disabled={isPending || Boolean(amountError)}
            icon={<CreditCard aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("recording") : submitLabel}
          </SubmitButton>
        )}
      </div>
    </ActionForm>
  );
}

export function RecordPaymentSheet({
  currency,
  invoiceId,
  invoiceNumber,
  balanceCents,
  totalCents,
  paidCents,
  studentName,
  recentPayments,
  triggerVariant,
  triggerSize,
  triggerClassName,
}: RecordPaymentSheetProps) {
  const translate = useTranslations("Memberships.invoices.record");
  const formatter = useFormatter();
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      <Button
        ref={triggerRef}
        variant={triggerVariant}
        size={triggerSize}
        className={triggerClassName}
        onClick={() => setOpen(true)}
      >
        <CreditCard aria-hidden="true" className="size-4" />
        {translate("record")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>
              {translate("title", { number: invoiceNumber })}
            </SheetTitle>
            <SheetDescription>
              {translate("balance", {
                amount: formatter.number(balanceCents / 100, {
                  style: "currency",
                  currency,
                }),
              })}
            </SheetDescription>
          </SheetHeader>
          <RecordPaymentForm
            key={`${open ? "open" : "closed"}:${invoiceId}`}
            currency={currency}
            invoiceId={invoiceId}
            invoiceNumber={invoiceNumber}
            balanceCents={balanceCents}
            totalCents={totalCents}
            paidCents={paidCents}
            studentName={studentName}
            recentPayments={recentPayments}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
