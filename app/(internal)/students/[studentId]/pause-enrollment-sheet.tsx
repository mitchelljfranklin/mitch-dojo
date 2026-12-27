"use client";

import { useTranslations } from "next-intl";
import { Pause, Save, X } from "lucide-react";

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
import { pauseEnrollmentAction } from "@/lib/actions/memberships";
import { useActionSheet } from "@/hooks/use-action-sheet";

type PauseEnrollmentSheetProps = {
  enrollmentId: string;
  studentId: string;
  planName: string;
};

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
          <form
            key={open ? "open" : "closed"}
            action={pauseEnrollmentAction}
            className="flex flex-1 flex-col gap-4 px-4"
          >
            <input type="hidden" name="enrollmentId" value={enrollmentId} />
            <input type="hidden" name="studentId" value={studentId} />
            <FormField label={translate("reason")} htmlFor="pause-reason">
              <Input
                id="pause-reason"
                name="pauseReason"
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
            <SheetFooter className="px-0">
              <SubmitButton
                icon={<Save aria-hidden="true" className="size-4" />}
              >
                {translate("submit")}
              </SubmitButton>
              <Button type="button" variant="outline" onClick={close}>
                <X aria-hidden="true" className="size-4" />
                {translate("cancel")}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
