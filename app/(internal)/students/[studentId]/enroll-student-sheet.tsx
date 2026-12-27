"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Check, Plus, Save, X } from "lucide-react";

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
  enrollStudentAction,
  type MembershipActionState,
} from "@/lib/actions/memberships";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";

type PlanOption = { id: string; name: string; planType: string };

type StudentMembershipsSheetProps = {
  studentId: string;
  plans: PlanOption[];
};

function todayIsoDate(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .slice(0, 10);
}

function EnrollForm({
  studentId,
  plans,
  onClose,
}: StudentMembershipsSheetProps & { onClose: () => void }) {
  const translate = useTranslations("Students.enroll");
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(enrollStudentAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <input type="hidden" name="studentId" value={studentId} />
      <FormField label={translate("plan")} htmlFor="enroll-plan">
        {(controlProps) => (
          <Select name="planId" required>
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
          defaultValue={todayIsoDate()}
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
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

export function EnrollStudentSheet({
  studentId,
  plans,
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
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{translate("title")}</SheetTitle>
            <SheetDescription>{translate("description")}</SheetDescription>
          </SheetHeader>
          <EnrollForm
            key={`${open ? "open" : "closed"}:${studentId}`}
            studentId={studentId}
            plans={plans}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
