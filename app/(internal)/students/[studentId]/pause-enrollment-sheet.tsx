"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Check, Pause, Save, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  pauseEnrollmentAction,
  type PauseEnrollmentState,
} from "@/lib/actions/memberships";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";

type PauseEnrollmentSheetProps = {
  enrollmentId: string;
  studentId: string;
  planName: string;
};

function PauseEnrollmentForm({
  enrollmentId,
  studentId,
  onClose,
}: Omit<PauseEnrollmentSheetProps, "planName"> & { onClose: () => void }) {
  const translate = useTranslations("Students.pause");
  const translateCommon = useTranslations("Common");
  const [state, formAction, isPending] = useActionState<
    PauseEnrollmentState,
    FormData
  >(pauseEnrollmentAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <input type="hidden" name="enrollmentId" value={enrollmentId} />
      <input type="hidden" name="studentId" value={studentId} />
      <FormField label={translate("reason")} htmlFor="pause-reason">
        <Input
          id="pause-reason"
          name="pauseReason"
          dir="auto"
          maxLength={120}
          placeholder={translate("reasonPlaceholder")}
        />
      </FormField>
      <FormField
        label={translate("resume")}
        htmlFor="pause-resume"
        helpText={translate("resumeNote")}
      >
        <Input id="pause-resume" name="resumeAt" type="date" />
      </FormField>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {saved && state.message ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <SheetFooter className="px-0">
        {saved ? (
          <Button type="button" onClick={closeSheet}>
            <Check aria-hidden="true" className="size-4" />
            {translateCommon("done")}
          </Button>
        ) : (
          <SubmitButton
            pending={isPending}
            disabled={isPending}
            icon={<Save aria-hidden="true" className="size-4" />}
          >
            {translate("submit")}
          </SubmitButton>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

// A membership hold: stops billing without ending the enrollment. An optional
// resume date lets the scheduler bring it back automatically.
export function PauseEnrollmentSheet({
  enrollmentId,
  studentId,
  planName,
}: PauseEnrollmentSheetProps) {
  const translate = useTranslations("Students.pause");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        <Pause aria-hidden="true" className="size-4" />
        {translate("button")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{translate("title", { plan: planName })}</SheetTitle>
            <SheetDescription>{translate("description")}</SheetDescription>
          </SheetHeader>
          <PauseEnrollmentForm
            key={`${open ? "open" : "closed"}:${enrollmentId}`}
            enrollmentId={enrollmentId}
            studentId={studentId}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
