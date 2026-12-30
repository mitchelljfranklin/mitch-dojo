"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  Info,
  UserPlus,
  X,
} from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { InfoCallout } from "@/components/info-callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  convertTrialAction,
  type ConvertTrialState,
} from "@/lib/actions/trials";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { focusMainContent, useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { localCalendarDateIso } from "@/lib/calendar-date";
import {
  addBillingDays,
  advanceBillingCycle,
  parseCalendarDateUtc,
} from "@/lib/billing-schedule";
import type { BillingPeriod } from "@/lib/schemas/membership";

type PlanOption = {
  id: string;
  name: string;
  planType: string;
  billingPeriod: string | null;
  priceCents: number;
  chargeOnlyWithAttendance?: boolean;
};

type ConvertTrialSheetProps = {
  studentId: string;
  studentName: string;
  studentMeta?: string;
  plans: PlanOption[];
  canBill: boolean;
  currency: string;
  invoiceDueDays: number;
  taxRatePercent: number;
};

const PLAN_TYPE_KEYS: Record<string, string> = {
  RECURRING: "planTypeRecurring",
  ITEM: "planTypeOneOff",
};

function ConvertTrialForm({
  studentId,
  plans,
  canBill,
  currency,
  invoiceDueDays,
  taxRatePercent,
  onClose,
}: Pick<
  ConvertTrialSheetProps,
  | "studentId"
  | "plans"
  | "canBill"
  | "currency"
  | "invoiceDueDays"
  | "taxRatePercent"
> & { onClose: () => void }) {
  const translate = useTranslations("Trials.convert");
  const translateMemberships = useTranslations("Memberships");
  const translateCommon = useTranslations("Common");
  const formatter = useFormatter();
  const [planId, setPlanId] = useState("");
  const [startDate, setStartDate] = useState(localCalendarDateIso());
  const [createFirstInvoice, setCreateFirstInvoice] = useState(false);
  const router = useRouter();
  const [state, formAction, isPending] = useActionState<
    ConvertTrialState,
    FormData
  >(convertTrialAction, undefined);
  useActionFeedback(state, { refresh: false });
  const saved = state !== undefined && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const savedRef = useRef(false);
  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);
  // Keep the result summary mounted and interactive until the sheet closes
  // (the converted row leaves the open pipeline on refresh).
  useEffect(
    () => () => {
      if (savedRef.current) {
        router.refresh();
        focusMainContent();
      }
    },
    [router],
  );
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
  const taxCents = selectedPlan
    ? Math.round(selectedPlan.priceCents * (taxRatePercent / 100))
    : 0;
  const firstInvoiceTotal = selectedPlan
    ? selectedPlan.priceCents + taxCents
    : 0;
  const firstInvoiceDueDate = startDateValue
    ? addBillingDays(startDateValue, invoiceDueDays)
    : null;
  const recurring = selectedPlan?.planType === "RECURRING";
  const period = (selectedPlan?.billingPeriod ?? "MONTHLY") as BillingPeriod;
  const nextBillingDate =
    recurring && startDateValue
      ? createFirstInvoice
        ? advanceBillingCycle(startDateValue, period)
        : startDateValue
      : null;

  return (
    <ActionForm
      action={formAction}
      className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
    >
      <input type="hidden" name="studentId" value={studentId} />

      {saved && state && state.ok ? (
        <div className="flex flex-col gap-4">
          <InfoCallout
            tone="info"
            title={translate("resultTitle")}
            icon={<BadgeCheck className="size-4" />}
          >
            <p>{state.message}</p>
          </InfoCallout>
          <dl className="divide-y rounded-xl border text-sm">
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <dt className="text-muted-foreground">
                {translate("resultStudent")}
              </dt>
              <dd className="font-medium">{translate("resultActive")}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <dt className="text-muted-foreground">
                {translate("resultTrial")}
              </dt>
              <dd className="font-medium">{translate("resultConverted")}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <dt className="text-muted-foreground">
                {translate("resultEnrollment")}
              </dt>
              <dd className="text-end font-medium">
                {state.result.enrollment
                  ? `${state.result.enrollment.planName} · ${translate("resultActive")}`
                  : translate("resultNoEnrollment")}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <dt className="text-muted-foreground">
                {translate("resultInvoice")}
              </dt>
              <dd className="text-end font-medium">
                {state.result.invoice ? (
                  <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <span className="tabular-nums">
                      #{state.result.invoice.number} ·{" "}
                      {money(state.result.invoice.totalCents)} ·{" "}
                      {translate("resultInvoiceOpen")}
                    </span>
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={`/memberships/invoices/${state.result.invoice.id}`}
                      >
                        <ExternalLink aria-hidden="true" className="size-3.5" />
                        {translate("openInvoice")}
                      </Link>
                    </Button>
                  </span>
                ) : (
                  translate("resultNoInvoice")
                )}
              </dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/students/${studentId}`}>
                <ExternalLink aria-hidden="true" className="size-4" />
                {translate("openStudent")}
              </Link>
            </Button>
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t pt-4">
            <Button type="button" onClick={closeSheet}>
              <CheckCircle2 aria-hidden="true" className="size-4" />
              {translateCommon("done")}
            </Button>
          </div>
        </div>
      ) : (
        <>
          {canBill && plans.length > 0 ? (
            <>
              <FormField
                label={translate("plan")}
                htmlFor={`convert-plan-${studentId}`}
              >
                {(controlProps) => (
                  <Select
                    name="planId"
                    value={planId}
                    onValueChange={setPlanId}
                  >
                    <SelectTrigger {...controlProps}>
                      <SelectValue placeholder={translate("noEnrollment")} />
                    </SelectTrigger>
                    <SelectContent>
                      {plans.map((plan) => (
                        <SelectItem key={plan.id} value={plan.id}>
                          <span dir="auto">{plan.name}</span> —{" "}
                          {money(plan.priceCents)}
                          {plan.billingPeriod
                            ? translate("periodSuffix", {
                                period: translateMemberships(
                                  `billingPeriod.${plan.billingPeriod}`,
                                ).toLowerCase(),
                              })
                            : ""}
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
                <button
                  type="button"
                  aria-pressed={planId === ""}
                  onClick={() => setPlanId("")}
                  className={`focus-visible:ring-ring/50 rounded-xl border p-3 text-start text-sm outline-none focus-visible:ring-2 ${
                    planId === ""
                      ? "border-primary bg-primary/5"
                      : "hover:bg-accent/40"
                  }`}
                >
                  <span className="font-medium">
                    {translate("noEnrollment")}
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {translate("noEnrollmentHint")}
                  </span>
                </button>
                {plans.map((plan) => {
                  const selected = planId === plan.id;
                  const gated =
                    plan.planType === "RECURRING" &&
                    plan.chargeOnlyWithAttendance;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setPlanId(plan.id)}
                      className={`focus-visible:ring-ring/50 rounded-xl border p-3 text-start text-sm outline-none focus-visible:ring-2 ${
                        selected
                          ? "border-primary bg-primary/5"
                          : "hover:bg-accent/40"
                      }`}
                    >
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium" dir="auto">
                          {plan.name}
                        </span>
                        <Badge variant="outline">
                          {translate(
                            PLAN_TYPE_KEYS[plan.planType] ?? "planTypeOneOff",
                          )}
                        </Badge>
                      </span>
                      <span className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-foreground font-medium tabular-nums">
                          {money(plan.priceCents)}
                        </span>
                        {plan.billingPeriod ? (
                          <span>
                            {translate("periodSuffix", {
                              period: translateMemberships(
                                `billingPeriod.${plan.billingPeriod}`,
                              ).toLowerCase(),
                            })}
                          </span>
                        ) : null}
                        {gated ? (
                          <Badge
                            variant="secondary"
                            className="bg-info/10 text-info-text"
                          >
                            {translate("attendanceGated")}
                          </Badge>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label={translate("startDate")}
                  htmlFor={`convert-start-${studentId}`}
                  helpText={translate("startDateHint", {
                    days: invoiceDueDays,
                  })}
                >
                  <Input
                    id={`convert-start-${studentId}`}
                    name="startDate"
                    type="date"
                    required
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                  />
                </FormField>
                <FormField label={translate("enrollmentStatus")}>
                  {() => (
                    <div className="border-input bg-muted/30 flex h-9 items-center rounded-md border px-3 text-sm">
                      {translate("resultActive")}
                    </div>
                  )}
                </FormField>
              </div>

              <label className="flex w-fit items-center gap-2 text-sm">
                <Checkbox
                  name="createFirstInvoice"
                  checked={createFirstInvoice}
                  disabled={!planId}
                  onCheckedChange={(checked) =>
                    setCreateFirstInvoice(checked === true)
                  }
                />
                {translate("createInvoice")}
              </label>

              {selectedPlan ? (
                <InfoCallout
                  tone="info"
                  title={translate("previewTitle")}
                  icon={<Info className="size-4" />}
                >
                  {recurring ? (
                    createFirstInvoice &&
                    firstInvoiceDueDate &&
                    nextBillingDate ? (
                      <span>
                        {translate("previewInvoice", {
                          amount: money(firstInvoiceTotal),
                          due: dateLabel(firstInvoiceDueDate),
                          days: invoiceDueDays,
                          next: dateLabel(nextBillingDate),
                        })}
                      </span>
                    ) : (
                      <span>
                        {translate("previewNoInvoiceRecurring", {
                          start: dateLabel(startDateValue ?? new Date()),
                          next: startDateValue ? dateLabel(startDateValue) : "",
                        })}
                      </span>
                    )
                  ) : createFirstInvoice && firstInvoiceDueDate ? (
                    <span>
                      {translate("previewInvoiceOneOff", {
                        amount: money(firstInvoiceTotal),
                        due: dateLabel(firstInvoiceDueDate),
                        days: invoiceDueDays,
                      })}
                    </span>
                  ) : (
                    <span>{translate("previewNoInvoiceOneOff")}</span>
                  )}
                </InfoCallout>
              ) : null}

              {selectedPlan?.chargeOnlyWithAttendance ? (
                <InfoCallout tone="info" title={translate("gatedTitle")}>
                  {translate("gatedBody")}
                </InfoCallout>
              ) : null}
            </>
          ) : null}
          {canBill && plans.length === 0 ? (
            <p className="text-muted-foreground text-xs">
              {translate("noPlans")}
            </p>
          ) : null}

          {state && "message" in state && !state.ok ? (
            <p className="text-destructive-text text-sm" role="alert">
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
              {translateCommon("cancel")}
            </Button>
            <SubmitButton
              type="submit"
              pending={isPending}
              disabled={isPending || !startDate}
              icon={<UserPlus aria-hidden="true" className="size-4" />}
            >
              {isPending ? translate("converting") : translate("submit")}
            </SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function ConvertTrialSheet({
  studentId,
  studentName,
  studentMeta,
  plans,
  canBill,
  currency,
  invoiceDueDays,
  taxRatePercent,
}: ConvertTrialSheetProps) {
  const translate = useTranslations("Trials.convert");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        ref={triggerRef}
        aria-label={`${translate("button")} — ${studentName}`}
        onClick={() => setOpen(true)}
      >
        <UserPlus aria-hidden="true" className="size-4" />
        {translate("button")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{translate("title", { name: studentName })}</SheetTitle>
            <SheetDescription>
              {studentMeta ? `${studentMeta} · ` : ""}
              {translate("description")}
            </SheetDescription>
          </SheetHeader>
          <ConvertTrialForm
            key={`${open ? "open" : "closed"}:${studentId}`}
            studentId={studentId}
            plans={plans}
            canBill={canBill}
            currency={currency}
            invoiceDueDays={invoiceDueDays}
            taxRatePercent={taxRatePercent}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
