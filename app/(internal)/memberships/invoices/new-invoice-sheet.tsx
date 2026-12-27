"use client";

import { useActionState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, Plus, X } from "lucide-react";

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
import { Textarea } from "@/components/ui/textarea";
import {
  createInvoiceAction,
  type MembershipActionState,
} from "@/lib/actions/memberships";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";

type PlanOption = {
  id: string;
  name: string;
  planType: string;
  priceCents: number;
};

type StudentOption = {
  id: string;
  firstName: string;
  lastName: string;
};

type LocationOption = {
  id: string;
  name: string;
};

type NewInvoiceSheetProps = {
  currency: string;
  students: StudentOption[];
  plans: PlanOption[];
  locations: LocationOption[];
};

function todayIsoDate(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .slice(0, 10);
}

function NewInvoiceForm({
  currency,
  students,
  plans,
  locations,
  onClose,
}: NewInvoiceSheetProps & { onClose: () => void }) {
  const translate = useTranslations("Memberships.invoices.new");
  const formatter = useFormatter();
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(createInvoiceAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <FormField label={translate("student")} htmlFor="invoice-student">
        {(controlProps) => (
          <Select name="studentId" required>
            <SelectTrigger {...controlProps}>
              <SelectValue placeholder={translate("chooseStudent")} />
            </SelectTrigger>
            <SelectContent>
              {students.map((student) => (
                <SelectItem key={student.id} value={student.id}>
                  <span dir="auto">
                    {student.firstName} {student.lastName}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <FormField label={translate("plan")} htmlFor="invoice-plan">
        {(controlProps) => (
          <Select name="planId" required>
            <SelectTrigger {...controlProps}>
              <SelectValue placeholder={translate("choosePlan")} />
            </SelectTrigger>
            <SelectContent>
              {plans.map((plan) => (
                <SelectItem key={plan.id} value={plan.id}>
                  {plan.name} (
                  {formatter.number(plan.priceCents / 100, {
                    style: "currency",
                    currency,
                  })}
                  )
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <FormField label={translate("due")} htmlFor="invoice-due">
        <Input
          id="invoice-due"
          name="dueDate"
          type="date"
          required
          defaultValue={todayIsoDate()}
        />
      </FormField>
      <FormField
        label={translate("location")}
        htmlFor="invoice-location"
        helpText={translate("locationHint")}
      >
        {(controlProps) => (
          <Select name="locationId" defaultValue="SCHOOL_WIDE">
            <SelectTrigger {...controlProps}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="SCHOOL_WIDE">
                {translate("schoolWide")}
              </SelectItem>
              {locations.map((location) => (
                <SelectItem key={location.id} value={location.id}>
                  <span dir="auto">{location.name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <FormField label={translate("notes")} htmlFor="invoice-notes">
        <Textarea
          id="invoice-notes"
          name="notes"
          dir="auto"
          maxLength={500}
          rows={2}
          placeholder={translate("notesPlaceholder")}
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
            icon={<Plus aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("creating") : translate("create")}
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

export function NewInvoiceSheet({
  currency,
  students,
  plans,
  locations,
}: NewInvoiceSheetProps) {
  const translate = useTranslations("Memberships.invoices.new");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      <Button ref={triggerRef} onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" className="size-4" />
        {translate("button")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{translate("title")}</SheetTitle>
            <SheetDescription>{translate("description")}</SheetDescription>
          </SheetHeader>
          <NewInvoiceForm
            key={open ? "open" : "closed"}
            currency={currency}
            students={students}
            plans={plans}
            locations={locations}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
