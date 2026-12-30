"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, Copy, Info, Plus, Trash2, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { InfoCallout } from "@/components/info-callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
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
import { Textarea } from "@/components/ui/textarea";
import {
  createInvoiceAction,
  type MembershipActionState,
} from "@/lib/actions/memberships";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { localCalendarDateIso } from "@/lib/calendar-date";
import {
  addBillingDays,
  billingDueDateIso,
  parseCalendarDateUtc,
} from "@/lib/billing-schedule";
import { priceInputSchema } from "@/lib/schemas/membership";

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
  activePlan: { id: string; name: string; priceCents: number } | null;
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
  invoiceDueDays: number;
  taxRatePercent: number;
  taxLabel: string;
};

type LineItemDraft = {
  key: number;
  description: string;
  quantity: string;
  unitPrice: string;
};

function defaultDueDate(invoiceDueDays: number): string {
  const today = parseCalendarDateUtc(localCalendarDateIso()) ?? new Date();
  return addBillingDays(today, invoiceDueDays).toISOString().slice(0, 10);
}

function NewInvoiceForm({
  currency,
  students,
  plans,
  locations,
  invoiceDueDays,
  taxRatePercent,
  taxLabel,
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
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const fieldErrors = state && "error" in state ? state.fieldErrors : undefined;
  const fieldError = (field: string) => fieldErrors?.[field];

  useEffect(() => {
    if (!state || !("error" in state) || !state.fieldErrors) return;
    const firstField = Object.keys(state.fieldErrors)[0];
    if (!firstField) return;
    const fieldIds: Record<string, string> = {
      studentId: "invoice-student",
      locationId: "invoice-location",
      planId: "invoice-plan",
      issueDate: "invoice-issue",
      dueDate: "invoice-due",
      notes: "invoice-notes",
    };
    let target: HTMLElement | null = null;
    if (firstField.startsWith("items.")) {
      const [, indexPart, part] = firstField.split(".");
      const itemIndex = Number(indexPart ?? 0);
      const inputName =
        part === "quantity"
          ? "itemQuantity"
          : part === "unitPrice"
            ? "itemUnitPrice"
            : "itemDescription";
      target =
        document.querySelectorAll<HTMLElement>(`[name="${inputName}"]`)[
          itemIndex
        ] ?? null;
    } else if (firstField === "items") {
      target = document.querySelector<HTMLElement>('[name="itemDescription"]');
    } else {
      target =
        document.getElementById(fieldIds[firstField] ?? firstField) ??
        document.querySelector<HTMLElement>(`[name="${firstField}"]`);
    }
    target?.focus();
  }, [state]);

  const nextItemKey = useRef(2);
  const [studentId, setStudentId] = useState("");
  const [planId, setPlanId] = useState("");
  const [issueDate, setIssueDate] = useState(localCalendarDateIso());
  const [dueDate, setDueDate] = useState(defaultDueDate(invoiceDueDays));
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [items, setItems] = useState<LineItemDraft[]>([
    { key: 1, description: "", quantity: "1", unitPrice: "" },
  ]);

  const selectedStudent = students.find((student) => student.id === studentId);
  const selectedPlan = plans.find((plan) => plan.id === planId);

  const money = (cents: number) => {
    try {
      return formatter.number(cents / 100, { style: "currency", currency });
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency}`;
    }
  };
  const dateLabel = (value: string) => {
    const parsed = parseCalendarDateUtc(value);
    if (!parsed) return "—";
    return formatter.dateTime(parsed, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  };

  const updateItem = (key: number, patch: Partial<LineItemDraft>) => {
    setItems((previous) =>
      previous.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  };
  const addItem = () => {
    setItems((previous) => [
      ...previous,
      {
        key: nextItemKey.current++,
        description: "",
        quantity: "1",
        unitPrice: "",
      },
    ]);
  };
  const removeItem = (key: number) => {
    setItems((previous) =>
      previous.length > 1
        ? previous.filter((item) => item.key !== key)
        : previous,
    );
  };
  const applyPlanItem = (plan: { name: string; priceCents: number }) => {
    const nextItem: LineItemDraft = {
      key: nextItemKey.current++,
      description: plan.name,
      quantity: "1",
      unitPrice: (plan.priceCents / 100).toFixed(2),
    };
    setItems([nextItem]);
  };
  const copySource =
    selectedStudent?.activePlan ??
    (selectedPlan
      ? {
          name: selectedPlan.name,
          priceCents: selectedPlan.priceCents,
        }
      : null);
  const handleCopyFromPlan = () => {
    if (copySource) applyPlanItem(copySource);
  };
  const handlePlanChange = (value: string) => {
    setPlanId(value);
    const plan = plans.find((entry) => entry.id === value);
    if (plan) {
      setItems((previous) => {
        const hasOnlyBlank =
          previous.length === 1 &&
          !previous[0]!.description.trim() &&
          !previous[0]!.unitPrice.trim();
        if (!hasOnlyBlank) return previous;
        return [
          {
            key: previous[0]!.key,
            description: plan.name,
            quantity: "1",
            unitPrice: (plan.priceCents / 100).toFixed(2),
          },
        ];
      });
    }
  };

  const pricedItems = items.map((item) => {
    const quantity = Math.max(0, Math.floor(Number(item.quantity) || 0));
    const price = priceInputSchema.safeParse(item.unitPrice);
    const unitPriceCents = price.success ? price.data : 0;
    return {
      ...item,
      quantityValue: quantity,
      unitPriceCents,
      lineTotalCents: quantity * unitPriceCents,
    };
  });
  const subtotalCents = pricedItems.reduce(
    (sum, item) => sum + item.lineTotalCents,
    0,
  );
  const taxCents = Math.round(subtotalCents * (taxRatePercent / 100));
  const totalCents = subtotalCents + taxCents;
  const studentOptions = students.map((student) => ({
    id: student.id,
    label: `${student.firstName} ${student.lastName}`,
  }));

  return (
    <ActionForm
      action={formAction}
      className="flex flex-1 flex-col overflow-y-auto"
    >
      <div className="grid gap-4 px-4 pb-4 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={translate("student")}
              htmlFor="invoice-student"
              error={fieldError("studentId")}
            >
              {(controlProps) => (
                <Combobox
                  name="studentId"
                  options={studentOptions}
                  placeholder={translate("chooseStudent")}
                  emptyText={translate("noStudents")}
                  onValueChange={setStudentId}
                  required
                  {...controlProps}
                />
              )}
            </FormField>
            <FormField
              label={translate("location")}
              htmlFor="invoice-location"
              error={fieldError("locationId")}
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
          </div>

          <FormField
            label={translate("planOptional")}
            htmlFor="invoice-plan"
            helpText={translate("planHint")}
          >
            {(controlProps) => (
              <Select
                name="planId"
                value={planId || "NONE"}
                onValueChange={(value) =>
                  handlePlanChange(value === "NONE" ? "" : value)
                }
              >
                <SelectTrigger {...controlProps}>
                  <SelectValue placeholder={translate("choosePlanOptional")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">
                    {translate("choosePlanOptional")}
                  </SelectItem>
                  {plans.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>
                      {plan.name} ({money(plan.priceCents)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={translate("issue")}
              htmlFor="invoice-issue"
              error={fieldError("issueDate")}
            >
              <Input
                id="invoice-issue"
                name="issueDate"
                type="date"
                required
                value={issueDate}
                onChange={(event) => {
                  const value = event.target.value;
                  setIssueDate(value);
                  if (!dueDateTouched) {
                    setDueDate(billingDueDateIso(value, invoiceDueDays) ?? "");
                  }
                }}
              />
            </FormField>
            <FormField
              label={translate("due")}
              htmlFor="invoice-due"
              error={fieldError("dueDate")}
            >
              <Input
                id="invoice-due"
                name="dueDate"
                type="date"
                required
                value={dueDate}
                onChange={(event) => {
                  setDueDate(event.target.value);
                  setDueDateTouched(true);
                }}
              />
            </FormField>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">{translate("lineItems")}</h3>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!copySource}
                  title={
                    copySource
                      ? translate("copyFromPlan")
                      : translate("copyFromPlanUnavailable")
                  }
                  onClick={handleCopyFromPlan}
                >
                  <Copy aria-hidden="true" className="size-4" />
                  {translate("copyFromPlan")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={addItem}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  {translate("addItem")}
                </Button>
              </div>
            </div>
            {fieldError("items") ? (
              <p className="text-destructive-text text-xs" role="alert">
                {fieldError("items")}
              </p>
            ) : null}
            {items.map((item, index) => (
              <fieldset
                key={item.key}
                className="flex min-w-0 flex-col gap-2 rounded-lg border p-3"
              >
                <legend className="sr-only">
                  {translate("itemNumber", { index: index + 1 })}
                </legend>
                <FormField
                  label={translate("itemDescriptionLabel")}
                  htmlFor={`item-${item.key}-description`}
                  error={fieldError(`items.${index}.description`)}
                >
                  <Input
                    id={`item-${item.key}-description`}
                    name="itemDescription"
                    dir="auto"
                    required
                    maxLength={200}
                    value={item.description}
                    placeholder={translate("descriptionPlaceholder")}
                    onChange={(event) =>
                      updateItem(item.key, { description: event.target.value })
                    }
                  />
                </FormField>
                <div className="flex flex-wrap items-end gap-2">
                  <FormField
                    label={translate("qty")}
                    htmlFor={`item-${item.key}-quantity`}
                    className="w-24"
                    error={fieldError(`items.${index}.quantity`)}
                  >
                    <Input
                      id={`item-${item.key}-quantity`}
                      name="itemQuantity"
                      type="number"
                      min={1}
                      max={999}
                      required
                      value={item.quantity}
                      onChange={(event) =>
                        updateItem(item.key, { quantity: event.target.value })
                      }
                    />
                  </FormField>
                  <FormField
                    label={translate("unitPrice")}
                    htmlFor={`item-${item.key}-price`}
                    className="w-32"
                    error={fieldError(`items.${index}.unitPrice`)}
                  >
                    <Input
                      id={`item-${item.key}-price`}
                      name="itemUnitPrice"
                      inputMode="decimal"
                      required
                      value={item.unitPrice}
                      placeholder={translate("unitPricePlaceholder")}
                      onChange={(event) =>
                        updateItem(item.key, { unitPrice: event.target.value })
                      }
                    />
                  </FormField>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive-text"
                    aria-label={translate("removeItem", { index: index + 1 })}
                    disabled={items.length <= 1}
                    onClick={() => removeItem(item.key)}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                    {translate("remove")}
                  </Button>
                </div>
              </fieldset>
            ))}
          </div>

          <FormField
            label={translate("notes")}
            htmlFor="invoice-notes"
            error={fieldError("notes")}
          >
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
        </div>

        <aside className="flex flex-col gap-3 lg:sticky lg:top-0">
          <div className="rounded-xl border p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">{translate("previewTitle")}</h3>
              <Badge variant="secondary" className="bg-info/10 text-info-text">
                {translate("previewStatus")}
              </Badge>
            </div>
            <div className="text-muted-foreground mt-2 space-y-1 text-xs">
              <p className="flex justify-between gap-2">
                <span>{translate("previewBilledTo")}</span>
                <span
                  className="text-foreground text-end font-medium"
                  dir="auto"
                >
                  {selectedStudent
                    ? `${selectedStudent.firstName} ${selectedStudent.lastName}`
                    : translate("previewNoStudent")}
                </span>
              </p>
              <p className="flex justify-between gap-2">
                <span>{translate("previewIssue")}</span>
                <span className="text-foreground tabular-nums">
                  {dateLabel(issueDate)}
                </span>
              </p>
              <p className="flex justify-between gap-2">
                <span>{translate("previewDue")}</span>
                <span className="text-foreground tabular-nums">
                  {dateLabel(dueDate)}
                </span>
              </p>
            </div>
            <div className="mt-3 border-t pt-2">
              {pricedItems.some(
                (item) =>
                  item.description.trim().length > 0 && item.lineTotalCents > 0,
              ) ? (
                <ul className="mb-2 space-y-1 text-xs">
                  {pricedItems
                    .filter((item) => item.description.trim().length > 0)
                    .map((item) => (
                      <li key={item.key} className="flex justify-between gap-2">
                        <span className="min-w-0 break-words" dir="auto">
                          {item.description}
                          {item.quantityValue !== 1
                            ? ` × ${item.quantityValue}`
                            : ""}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {money(item.lineTotalCents)}
                        </span>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-muted-foreground mb-2 text-xs">
                  {translate("previewEmpty")}
                </p>
              )}
              <dl className="space-y-1 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {translate("previewSubtotal")}
                  </dt>
                  <dd className="tabular-nums">{money(subtotalCents)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {taxRatePercent > 0
                      ? `${translate("previewTax")} (${taxLabel} ${taxRatePercent}%)`
                      : translate("previewTax")}
                  </dt>
                  <dd className="tabular-nums">{money(taxCents)}</dd>
                </div>
                <div className="flex justify-between gap-2 border-t pt-1 font-semibold">
                  <dt>{translate("previewTotal")}</dt>
                  <dd className="tabular-nums">{money(totalCents)}</dd>
                </div>
              </dl>
            </div>
          </div>
          <InfoCallout
            tone="info"
            title={translate("numberingTitle")}
            icon={<Info className="size-4" />}
          >
            {translate("numberingBody")}
          </InfoCallout>
        </aside>
      </div>

      <div className="bg-background sticky bottom-0 mt-auto flex flex-wrap items-center justify-end gap-2 border-t px-4 py-4">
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
            {isPending
              ? translate("creating")
              : totalCents > 0
                ? translate("submitAmount", { amount: money(totalCents) })
                : translate("create")}
          </SubmitButton>
        )}
      </div>
    </ActionForm>
  );
}

export function NewInvoiceSheet({
  currency,
  students,
  plans,
  locations,
  invoiceDueDays,
  taxRatePercent,
  taxLabel,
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
        <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle>{translate("title")}</SheetTitle>
            <SheetDescription>{translate("subtitle")}</SheetDescription>
          </SheetHeader>
          <NewInvoiceForm
            key={open ? "open" : "closed"}
            currency={currency}
            students={students}
            plans={plans}
            locations={locations}
            invoiceDueDays={invoiceDueDays}
            taxRatePercent={taxRatePercent}
            taxLabel={taxLabel}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
