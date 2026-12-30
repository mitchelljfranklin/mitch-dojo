"use client";

import { useActionState, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Check, Info, PauseCircle, Plus, Save, X } from "lucide-react";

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
  enrollStudentAction,
  type MembershipActionState,
} from "@/lib/actions/memberships";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { localCalendarDateIso } from "@/lib/calendar-date";
import {
  addBillingDays,
  advanceBillingCycle,
  parseCalendarDateUtc,
} from "@/lib/billing-schedule";
import {
  invoiceTotalWithTaxCents,
  resolveEnrollPreviewMode,
} from "@/lib/membership-preview";
import type { BillingPeriod } from "@/lib/schemas/membership";

type PlanOption = {
  id: string;
  name: string;
  planType: string;
  billingPeriod: string | null;
  priceCents: number;
  chargeOnlyWithAttendance?: boolean;
};

type StudentMembershipsSheetProps = {
  studentId: string;
  plans: PlanOption[];
  currency: string;
  invoiceDueDays: number;
  overdueDays: number;
  suspended: boolean;
  suspendAfterDays: number;
  taxRatePercent?: number;
};

function EnrollForm({
  studentId,
  plans,
  currency,
  invoiceDueDays,
  overdueDays,
  suspended,
  suspendAfterDays,
  taxRatePercent = 0,
  onClose,
}: StudentMembershipsSheetProps & { onClose: () => void }) {
  const translate = useTranslations("Students.enroll");
  const translateMemberships = useTranslations("Memberships");
  const formatter = useFormatter();
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(enrollStudentAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const [planId, setPlanId] = useState("");
  const [startDate, setStartDate] = useState(localCalendarDateIso());
  const selectedPlan = plans.find((plan) => plan.id === planId) ?? null;

  const money = (cents: number) => {
    try {
      return formatter.number(cents / 100, { style: "currency", currency });
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency}`;
    }
  };
  const dateLabel = (date: Date) =>
    formatter.dateTime(date, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const startDateValue = parseCalendarDateUtc(startDate);
  const dueDate = startDateValue
    ? addBillingDays(startDateValue, invoiceDueDays)
    : null;
  const previewMode = selectedPlan
    ? resolveEnrollPreviewMode(selectedPlan.planType, startDate)
    : null;
  const period = (selectedPlan?.billingPeriod ?? "MONTHLY") as BillingPeriod;
  const nextCycle =
    previewMode === "recurring" && startDateValue
      ? advanceBillingCycle(startDateValue, period)
      : null;
  const firstInvoiceTotalCents = selectedPlan
    ? invoiceTotalWithTaxCents(selectedPlan.priceCents, taxRatePercent)
    : 0;

  return (
    <ActionForm
      action={formAction}
      className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
    >
      <input type="hidden" name="studentId" value={studentId} />

      {suspended ? (
        <InfoCallout tone="warning" title={translate("suspendedTitle")}>
          {translate("suspendedBody", {
            days: overdueDays,
            limit: suspendAfterDays,
          })}
        </InfoCallout>
      ) : overdueDays > 0 ? (
        <InfoCallout tone="warning" title={translate("overdueTitle")}>
          {translate("overdueBody", { days: overdueDays })}
        </InfoCallout>
      ) : null}

      <FormField label={translate("plan")} htmlFor="enroll-plan">
        {(controlProps) => (
          <Select
            name="planId"
            required
            value={planId}
            onValueChange={setPlanId}
          >
            <SelectTrigger {...controlProps}>
              <SelectValue placeholder={translate("choosePlan")} />
            </SelectTrigger>
            <SelectContent>
              {plans.map((plan) => (
                <SelectItem key={plan.id} value={plan.id}>
                  {plan.name}
                  {plan.planType === "ITEM" ? translate("oneOff") : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>

      <div
        role="group"
        aria-label={translate("planCardsAria")}
        className="flex flex-col gap-2"
      >
        {plans.map((plan) => {
          const selected = planId === plan.id;
          const gated =
            plan.planType === "RECURRING" && plan.chargeOnlyWithAttendance;
          return (
            <button
              key={plan.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setPlanId(plan.id)}
              className={`focus-visible:ring-ring/50 rounded-xl border p-3 text-start text-sm outline-none focus-visible:ring-2 ${
                selected ? "border-primary bg-primary/5" : "hover:bg-accent/40"
              }`}
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium" dir="auto">
                  {plan.name}
                </span>
                <Badge variant="outline">
                  {plan.planType === "ITEM"
                    ? translateMemberships("planType.oneOff")
                    : translateMemberships("planType.recurring")}
                </Badge>
              </span>
              <span className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-foreground font-medium tabular-nums">
                  {money(plan.priceCents)}
                </span>
                {plan.billingPeriod ? (
                  <span>
                    /{" "}
                    {translateMemberships(
                      `billingPeriod.${plan.billingPeriod}`,
                    ).toLowerCase()}
                  </span>
                ) : null}
                {gated ? (
                  <Badge
                    variant="secondary"
                    className="bg-info/10 text-info-text"
                  >
                    {translateMemberships("planType.attendanceGated")}
                  </Badge>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      <FormField
        label={translate("start")}
        htmlFor="enroll-start"
        helpText={translate("note")}
      >
        <Input
          id="enroll-start"
          name="startDate"
          type="date"
          required
          value={startDate}
          onChange={(event) => setStartDate(event.target.value)}
        />
      </FormField>

      {selectedPlan ? (
        <InfoCallout
          tone="info"
          title={translate("billingPreviewTitle")}
          icon={<Info className="size-4" />}
        >
          {previewMode === "recurring" ? (
            startDateValue && dueDate && nextCycle ? (
              <div className="flex flex-col gap-1">
                <p>
                  {translate("recurringNoInvoiceNow", {
                    start: dateLabel(startDateValue),
                  })}
                </p>
                <p>
                  {translate("firstInvoiceAmount", {
                    amount: money(firstInvoiceTotalCents),
                  })}
                </p>
                <p>
                  {translate("recurringNextInvoice", {
                    start: dateLabel(startDateValue),
                    due: dateLabel(dueDate),
                    days: invoiceDueDays,
                    next: dateLabel(nextCycle),
                  })}
                </p>
                {selectedPlan.chargeOnlyWithAttendance ? (
                  <p>{translate("gatedNote")}</p>
                ) : null}
              </div>
            ) : (
              <p>{translate("previewInvalidDate")}</p>
            )
          ) : previewMode === "invalid-date" ? (
            <p>{translate("previewInvalidDate")}</p>
          ) : (
            <div className="flex flex-col gap-1">
              <p>
                {translate("oneOffNoBilling", {
                  plan: selectedPlan.name,
                })}
              </p>
              <p>
                {translate("firstInvoiceAmount", {
                  amount: money(firstInvoiceTotalCents),
                })}
              </p>
            </div>
          )}
        </InfoCallout>
      ) : null}

      <InfoCallout
        tone="neutral"
        title={translate("holdTitle")}
        icon={<PauseCircle className="size-4" />}
      >
        {translate("holdBody")}
      </InfoCallout>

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
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
        {saved ? (
          <Button type="button" onClick={closeSheet}>
            <Check aria-hidden="true" className="size-4" />
            {translate("done")}
          </Button>
        ) : (
          <SubmitButton
            pending={isPending}
            type="submit"
            disabled={isPending}
            icon={<Save aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("enrolling") : translate("submit")}
          </SubmitButton>
        )}
      </div>
    </ActionForm>
  );
}

export function EnrollStudentSheet({
  studentId,
  plans,
  currency,
  invoiceDueDays,
  overdueDays,
  suspended,
  suspendAfterDays,
  taxRatePercent = 0,
}: StudentMembershipsSheetProps) {
  const translate = useTranslations("Students.enroll");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      <Button
        ref={triggerRef}
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden="true" className="size-4" />
        {translate("button")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{translate("title")}</SheetTitle>
            <SheetDescription>{translate("description")}</SheetDescription>
          </SheetHeader>
          <EnrollForm
            key={`${open ? "open" : "closed"}:${studentId}`}
            studentId={studentId}
            plans={plans}
            currency={currency}
            invoiceDueDays={invoiceDueDays}
            overdueDays={overdueDays}
            suspended={suspended}
            suspendAfterDays={suspendAfterDays}
            taxRatePercent={taxRatePercent}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
