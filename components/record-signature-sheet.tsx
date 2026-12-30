"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Pencil, Save } from "lucide-react";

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
  recordAgreementSignatureAction,
  type AgreementSignatureState,
} from "@/lib/actions/agreements";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";

type RecordSignatureSheetProps = {
  studentId: string;
  documentId: string;
  documentLabel: string;
  activeVersion: number;
  compact?: boolean;
  triggerAriaLabel?: string;
};

function todayIsoDate(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .slice(0, 10);
}

function RecordSignatureForm({
  studentId,
  documentId,
  activeVersion,
  onClose,
}: Omit<
  RecordSignatureSheetProps,
  "documentLabel" | "compact" | "triggerAriaLabel"
> & {
  onClose: () => void;
}) {
  const translate = useTranslations("Students.signature");
  const translateCommon = useTranslations("Common");
  const [state, formAction, isPending] = useActionState<
    AgreementSignatureState,
    FormData
  >(recordAgreementSignatureAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-4 px-4">
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="documentId" value={documentId} />
      <FormField label={translate("who")} htmlFor={`signedBy-${documentId}`}>
        <Input
          id={`signedBy-${documentId}`}
          name="signedByName"
          dir="auto"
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
      {saved && state && state.message ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <SheetFooter className="px-0">
        {saved ? (
          <Button type="button" onClick={closeSheet}>
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {translateCommon("done")}
          </Button>
        ) : (
          <SubmitButton
            pending={isPending}
            disabled={isPending}
            icon={<Save aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("recording") : translate("submit")}
          </SubmitButton>
        )}
      </SheetFooter>
    </ActionForm>
  );
}

export function RecordSignatureSheet({
  studentId,
  documentId,
  documentLabel,
  activeVersion,
  compact = false,
  triggerAriaLabel,
}: RecordSignatureSheetProps) {
  const translate = useTranslations("Students.signature");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      {compact ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-6 px-1.5"
          ref={triggerRef}
          aria-label={triggerAriaLabel ?? translate("record")}
          title={triggerAriaLabel ?? translate("record")}
          onClick={() => setOpen(true)}
        >
          <Pencil aria-hidden="true" className="size-3.5" />
        </Button>
      ) : (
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
      )}
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>
              {translate("title", { document: documentLabel })}
            </SheetTitle>
            <SheetDescription>{translate("description")}</SheetDescription>
          </SheetHeader>
          <RecordSignatureForm
            key={`${open ? "open" : "closed"}:${documentId}`}
            studentId={studentId}
            documentId={documentId}
            activeVersion={activeVersion}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
