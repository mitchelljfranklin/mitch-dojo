"use client";

import { useActionState, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  CheckCircle2,
  Info,
  Pencil,
  Plus,
  Save,
  Trash2,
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
import { Textarea } from "@/components/ui/textarea";
import {
  createMembershipPlanAction,
  updateMembershipPlanAction,
  type MembershipActionState,
} from "@/lib/actions/memberships";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { BILLING_PERIODS, priceInputSchema } from "@/lib/schemas/membership";

type PlanFormValues = {
  id: string;
  name: string;
  description: string;
  planType: "RECURRING" | "ITEM";
  billingPeriod: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | null;
  price: string;
  isActive: boolean;
  chargeOnlyWithAttendance: boolean;
  enrollmentCount: number;
};

type PlanFormSheetProps =
  | { mode: "create"; currency: string; plan?: undefined }
  | { mode: "edit"; currency: string; plan: PlanFormValues };

function PlanForm({
  mode,
  currency,
  plan,
  onClose,
}: PlanFormSheetProps & { onClose: () => void }) {
  const translate = useTranslations("Memberships");
  const formatter = useFormatter();
  const [planType, setPlanType] = useState<"RECURRING" | "ITEM">(
    plan?.planType ?? "RECURRING",
  );
  const [name, setName] = useState(plan?.name ?? "");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [billingPeriod, setBillingPeriod] = useState(
    plan?.billingPeriod ?? "MONTHLY",
  );
  const [price, setPrice] = useState(plan?.price ?? "");
  const [isActive, setIsActive] = useState(plan ? plan.isActive : true);
  const [chargeOnly, setChargeOnly] = useState(
    plan?.chargeOnlyWithAttendance ?? false,
  );
  const action =
    mode === "create" ? createMembershipPlanAction : updateMembershipPlanAction;
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(action, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const fieldErrors = state && "error" in state ? state.fieldErrors : undefined;
  const fieldError = (field: string) => fieldErrors?.[field];

  const parsedPrice = priceInputSchema.safeParse(price);
  const priceCents = parsedPrice.success ? parsedPrice.data : null;
  const money = (cents: number) => {
    try {
      return formatter.number(cents / 100, { style: "currency", currency });
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency}`;
    }
  };
  const periodLabel =
    planType === "RECURRING"
      ? translate(`billingPeriod.${billingPeriod}`)
      : null;

  return (
    <ActionForm
      action={formAction}
      className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
    >
      {plan ? <input type="hidden" name="planId" value={plan.id} /> : null}
      <FormField
        label={`${translate("plan.name")} *`}
        htmlFor="plan-name"
        error={fieldError("name")}
      >
        <Input
          id="plan-name"
          name="name"
          dir="auto"
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={translate("plan.namePlaceholder")}
        />
      </FormField>
      <FormField
        label={translate("plan.descriptionLabel")}
        htmlFor="plan-description"
        error={fieldError("description")}
      >
        <Textarea
          id="plan-description"
          name="description"
          dir="auto"
          maxLength={500}
          rows={2}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={translate("plan.descriptionPlaceholder")}
        />
      </FormField>
      <FormField label={translate("plan.type")} htmlFor="plan-type">
        {(controlProps) => (
          <>
            <input type="hidden" name="planType" value={planType} />
            <Select
              value={planType}
              onValueChange={(value) => {
                setPlanType(value as "RECURRING" | "ITEM");
              }}
            >
              <SelectTrigger {...controlProps}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="RECURRING">
                  {translate("planType.recurring")}
                </SelectItem>
                <SelectItem value="ITEM">
                  {translate("planType.oneOffItem")}
                </SelectItem>
              </SelectContent>
            </Select>
          </>
        )}
      </FormField>
      <InfoCallout tone="info" icon={<Info className="size-4" />}>
        {planType === "RECURRING"
          ? translate("plan.typeRecurringHelp")
          : translate("plan.typeItemHelp")}
      </InfoCallout>
      {planType === "RECURRING" ? (
        <>
          <FormField
            label={translate("plan.billingPeriod")}
            htmlFor="plan-billing-period"
            error={fieldError("billingPeriod")}
          >
            {(controlProps) => (
              <Select
                name="billingPeriod"
                value={billingPeriod}
                onValueChange={(value) =>
                  setBillingPeriod(
                    value as "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY",
                  )
                }
              >
                <SelectTrigger {...controlProps}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BILLING_PERIODS.map((period) => (
                    <SelectItem key={period} value={period}>
                      {translate(`billingPeriod.${period}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </FormField>
          <label className="flex flex-col gap-2 rounded-md border p-3 text-sm">
            <span className="flex items-center gap-2">
              <Checkbox
                name="chargeOnlyWithAttendance"
                checked={chargeOnly}
                onCheckedChange={(checked) => setChargeOnly(checked === true)}
              />
              <span className="font-medium">
                {translate("plan.chargeOnly")}
              </span>
            </span>
            <span className="text-muted-foreground block text-xs">
              {translate("plan.chargeOnlyHint")}
            </span>
          </label>
        </>
      ) : null}
      <FormField
        label={`${translate("plan.price", { currency })} *`}
        htmlFor="plan-price"
        error={fieldError("price")}
      >
        <Input
          id="plan-price"
          name="price"
          required
          inputMode="decimal"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          placeholder={translate("plan.pricePlaceholder")}
        />
      </FormField>
      <label className="flex items-center gap-2 rounded-md border p-3 text-sm">
        <Checkbox
          name="isActive"
          checked={isActive}
          onCheckedChange={(checked) => setIsActive(checked === true)}
        />
        <span>
          <span className="block font-medium">{translate("plan.active")}</span>
          <span className="text-muted-foreground block text-xs">
            {translate("plan.activeHint")}
          </span>
        </span>
      </label>

      <div className="rounded-xl border p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium">
            {translate("plan.previewTitle")}
          </h3>
          <Badge
            variant="secondary"
            className={
              isActive
                ? "bg-success/10 text-success-text"
                : "bg-muted text-muted-foreground"
            }
          >
            {isActive
              ? translate("plan.previewActive")
              : translate("plan.previewInactive")}
          </Badge>
        </div>
        <p className="truncate font-semibold" dir="auto">
          {name.trim() || translate("plan.previewEmptyName")}
        </p>
        {description.trim() ? (
          <p className="text-muted-foreground mt-0.5 text-xs" dir="auto">
            {description}
          </p>
        ) : null}
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
          {planType === "RECURRING" ? (
            <>
              <span>{translate("planType.recurring")}</span>
              {periodLabel ? <span>· {periodLabel}</span> : null}
              {priceCents !== null ? (
                <span className="font-medium tabular-nums">
                  · {money(priceCents)}
                </span>
              ) : null}
              {chargeOnly ? (
                <Badge
                  variant="secondary"
                  className="bg-warning/10 text-warning-text"
                >
                  {translate("planType.attendanceGated")}
                </Badge>
              ) : null}
            </>
          ) : (
            <>
              <span>{translate("planType.oneOff")}</span>
              {priceCents !== null ? (
                <span className="font-medium tabular-nums">
                  · {money(priceCents)}
                </span>
              ) : null}
            </>
          )}
        </p>
        {planType === "RECURRING" && chargeOnly ? (
          <p className="text-muted-foreground mt-1 text-xs">
            {translate("plan.gatedPreviewHint")}
          </p>
        ) : null}
      </div>

      {plan && plan.enrollmentCount > 0 ? (
        <InfoCallout
          tone="warning"
          title={translate("plan.deleteBlockedTitle")}
          icon={<Trash2 className="size-4" />}
        >
          {translate("plan.deleteBlockedBody", {
            count: plan.enrollmentCount,
          })}
        </InfoCallout>
      ) : (
        <InfoCallout
          tone="neutral"
          title={translate("plan.deleteNoteTitle")}
          icon={<Info className="size-4" />}
        >
          {translate("plan.deleteNoteBody")}
        </InfoCallout>
      )}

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
          {translate("plan.cancel")}
        </Button>
        {saved ? (
          <Button type="button" onClick={closeSheet}>
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {translate("plan.done")}
          </Button>
        ) : (
          <SubmitButton
            type="submit"
            pending={isPending}
            disabled={isPending}
            icon={
              mode === "create" ? (
                <Plus aria-hidden="true" className="size-4" />
              ) : (
                <Save aria-hidden="true" className="size-4" />
              )
            }
          >
            {isPending
              ? translate("plan.saving")
              : mode === "create"
                ? translate("plan.create")
                : translate("plan.save")}
          </SubmitButton>
        )}
      </div>
    </ActionForm>
  );
}

export function PlanFormSheet({ mode, currency, plan }: PlanFormSheetProps) {
  const translate = useTranslations("Memberships");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      <Button
        size={mode === "create" ? "default" : "sm"}
        variant={mode === "create" ? "default" : "ghost"}
        className={mode === "edit" ? "h-8 px-2 text-xs" : undefined}
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        {mode === "create" ? (
          <Plus aria-hidden="true" className="size-4" />
        ) : (
          <Pencil aria-hidden="true" className="size-4" />
        )}
        {mode === "create" ? translate("plan.new") : translate("plan.edit")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>
              {mode === "create"
                ? translate("plan.newTitle")
                : translate("plan.editTitle", { name: plan?.name ?? "" })}
            </SheetTitle>
            <SheetDescription>{translate("plan.description")}</SheetDescription>
          </SheetHeader>
          {mode === "create" ? (
            <PlanForm
              key={`${open ? "open" : "closed"}:new`}
              mode="create"
              currency={currency}
              onClose={close}
            />
          ) : (
            <PlanForm
              key={`${open ? "open" : "closed"}:${plan.id}`}
              mode="edit"
              currency={currency}
              plan={plan}
              onClose={close}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
