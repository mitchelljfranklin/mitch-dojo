"use client";

import { useActionState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, CreditCard, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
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
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  recordPaymentAction,
  type MembershipActionState,
} from "@/lib/actions/memberships";
import { PAYMENT_METHODS } from "@/lib/schemas/membership";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";

type RecordPaymentSheetProps = {
  currency: string;
  invoiceId: string;
  invoiceNumber: number;
  balanceCents: number;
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
  balanceCents,
  onClose,
}: Pick<RecordPaymentSheetProps, "currency" | "invoiceId" | "balanceCents"> & {
  onClose: () => void;
}) {
  const translate = useTranslations("Memberships.invoices.record");
  const translateInvoices = useTranslations("Memberships.invoices");
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(recordPaymentAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <FormField
        label={translate("amount", { currency })}
        htmlFor="payment-amount"
      >
        <Input
          id="payment-amount"
          name="amount"
          required
          inputMode="decimal"
          defaultValue={(balanceCents / 100).toFixed(2)}
        />
      </FormField>
      <FormField label={translate("method")} htmlFor="payment-method">
        {(controlProps) => (
          <Select name="method" defaultValue="CASH">
            <SelectTrigger {...controlProps}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAYMENT_METHODS.map((method) => (
                <SelectItem key={method} value={method}>
                  {translateInvoices(`paymentMethod.${method}`)}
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
      <FormField label={translate("reference")} htmlFor="payment-reference">
        <Input
          id="payment-reference"
          name="reference"
          dir="auto"
          maxLength={120}
          placeholder={translate("referencePlaceholder")}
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
          <Button type="button" onClick={onClose}>
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {translate("done")}
          </Button>
        ) : (
          <SubmitButton
            type="submit"
            pending={isPending}
            disabled={isPending}
            icon={<CreditCard aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("recording") : translate("record")}
          </SubmitButton>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

export function RecordPaymentSheet({
  currency,
  invoiceId,
  invoiceNumber,
  balanceCents,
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
            balanceCents={balanceCents}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
