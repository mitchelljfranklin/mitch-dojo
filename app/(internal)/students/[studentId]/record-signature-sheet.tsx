"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Pencil, Save } from "lucide-react";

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
  recordAgreementSignatureAction,
  type AgreementSignatureState,
} from "@/lib/actions/agreements";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";

type RecordSignatureSheetProps = {
  studentId: string;
  documentId: string;
  documentLabel: string;
  activeVersion: number;
};

function todayIsoDate(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .slice(0, 10);
}

export function RecordSignatureSheet({
  studentId,
  documentId,
  documentLabel,
  activeVersion,
}: RecordSignatureSheetProps) {
  const translate = useTranslations("Students.signature");
  const { open, setOpen, onOpenChange, triggerRef } = useActionSheet();
  const [state, formAction, isPending] = useActionState<
    AgreementSignatureState,
    FormData
  >(recordAgreementSignatureAction, undefined);
  useActionFeedback(state);

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        <Pencil aria-hidden="true" className="size-4" />
        {translate("record")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          key={open ? "open" : "closed"}
          className="w-full overflow-y-auto sm:max-w-md"
        >
          <SheetHeader>
            <SheetTitle>
              {translate("title", { document: documentLabel })}
            </SheetTitle>
            <SheetDescription>{translate("description")}</SheetDescription>
          </SheetHeader>
          <form action={formAction} className="flex flex-col gap-4">
            <input type="hidden" name="studentId" value={studentId} />
            <input type="hidden" name="documentId" value={documentId} />
            <FormField
              label={translate("who")}
              htmlFor={`signedBy-${documentId}`}
            >
              <Input
                id={`signedBy-${documentId}`}
                name="signedByName"
                required
                placeholder={translate("whoPlaceholder")}
              />
            </FormField>
            <FormField
              label={translate("date")}
              htmlFor={`signedAt-${documentId}`}
              helpText={translate("versionNote", { version: activeVersion })}
            >
              <Input
                id={`signedAt-${documentId}`}
                name="signedAt"
                type="date"
                defaultValue={todayIsoDate()}
                max={todayIsoDate()}
              />
            </FormField>
            {state && !state.ok ? (
              <p className="text-destructive-text text-sm" role="alert">
                {state.message}
              </p>
            ) : null}
            <SheetFooter>
              <SubmitButton
                pending={isPending}
                disabled={isPending}
                icon={<Save aria-hidden="true" className="size-4" />}
              >
                {isPending ? translate("recording") : translate("submit")}
              </SubmitButton>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
