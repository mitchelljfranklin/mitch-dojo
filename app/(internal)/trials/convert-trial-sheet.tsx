"use client";

import { ActionForm } from "@/components/action-form";
import { useState } from "react";
import { useActionState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { UserPlus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  convertTrialAction,
  type ConvertTrialState,
} from "@/lib/actions/trials";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";

type PlanOption = {
  id: string;
  name: string;
  planType: string;
  billingPeriod: string | null;
  priceCents: number;
};

type ConvertTrialSheetProps = {
  studentId: string;
  studentName: string;
  plans: PlanOption[];
  canBill: boolean;
  currency: string;
};

export function ConvertTrialSheet({
  studentId,
  studentName,
  plans,
  canBill,
  currency,
}: ConvertTrialSheetProps) {
  const translate = useTranslations("Trials.convert");
  const translateMemberships = useTranslations("Memberships");
  const translateCommon = useTranslations("Common");
  const formatter = useFormatter();
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();
  const [planId, setPlanId] = useState("");
  const [state, formAction, isPending] = useActionState<
    ConvertTrialState,
    FormData
  >(convertTrialAction, undefined);
  useActionFeedback(state);

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        <UserPlus aria-hidden="true" className="size-4" />
        {translate("button")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        {/* Keyed on open state: reopening picks up fresh data after the
            refresh triggered by useActionFeedback. */}
        <SheetContent
          key={open ? "open" : "closed"}
          className="w-full overflow-y-auto sm:max-w-md"
        >
          <SheetHeader>
            <SheetTitle>{translate("title", { name: studentName })}</SheetTitle>
            <SheetDescription>{translate("description")}</SheetDescription>
          </SheetHeader>
          <ActionForm
            action={formAction}
            className="flex flex-1 flex-col gap-5 px-4"
          >
            <input type="hidden" name="studentId" value={studentId} />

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
                            {plan.name} —{" "}
                            {formatter.number(plan.priceCents / 100, {
                              style: "currency",
                              currency,
                            })}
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
                <label className="flex w-fit items-center gap-2 text-sm">
                  <Checkbox name="createFirstInvoice" disabled={!planId} />
                  {translate("createInvoice")}
                </label>
              </>
            ) : null}

            {canBill && plans.length === 0 ? (
              <p className="text-muted-foreground text-xs">
                {translate("noPlans")}
              </p>
            ) : null}

            {state && !state.ok ? (
              <p className="text-destructive-text text-sm" role="alert">
                {state.message}
              </p>
            ) : null}

            <SheetFooter className="px-0">
              <Button type="submit" disabled={isPending}>
                <UserPlus aria-hidden="true" className="size-4" />
                {isPending ? translate("converting") : translate("submit")}
              </Button>
              <Button type="button" variant="outline" onClick={close}>
                <X aria-hidden="true" className="size-4" />
                {translateCommon("cancel")}
              </Button>
            </SheetFooter>
          </ActionForm>
        </SheetContent>
      </Sheet>
    </>
  );
}
