"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Pencil, Plus, Save, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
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
  SheetFooter,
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
import { BILLING_PERIODS } from "@/lib/schemas/membership";

type PlanFormValues = {
  id: string;
  name: string;
  description: string;
  planType: "RECURRING" | "ITEM";
  billingPeriod: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | null;
  price: string;
  isActive: boolean;
  chargeOnlyWithAttendance: boolean;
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
  const [planType, setPlanType] = useState<"RECURRING" | "ITEM">(
    plan?.planType ?? "RECURRING",
  );
  const action =
    mode === "create" ? createMembershipPlanAction : updateMembershipPlanAction;
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(action, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      {plan ? <input type="hidden" name="planId" value={plan.id} /> : null}
      <FormField label={translate("plan.name")} htmlFor="plan-name">
        <Input
          id="plan-name"
          name="name"
          dir="auto"
          required
          maxLength={80}
          defaultValue={plan?.name}
          placeholder={translate("plan.namePlaceholder")}
        />
      </FormField>
      <FormField
        label={translate("plan.descriptionLabel")}
        htmlFor="plan-description"
      >
        <Textarea
          id="plan-description"
          name="description"
          dir="auto"
          maxLength={500}
          rows={2}
          defaultValue={plan?.description}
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
      {planType === "RECURRING" ? (
        <>
          <FormField
            label={translate("plan.billingPeriod")}
            htmlFor="plan-billing-period"
          >
            {(controlProps) => (
              <Select
                name="billingPeriod"
                defaultValue={plan?.billingPeriod ?? "MONTHLY"}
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
                defaultChecked={plan?.chargeOnlyWithAttendance ?? false}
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
        label={translate("plan.price", { currency })}
        htmlFor="plan-price"
      >
        <Input
          id="plan-price"
          name="price"
          required
          inputMode="decimal"
          defaultValue={plan?.price}
          placeholder={translate("plan.pricePlaceholder")}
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
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translate("plan.cancel")}
        </Button>
      </SheetFooter>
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
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>
              {mode === "create"
                ? translate("plan.new")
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
