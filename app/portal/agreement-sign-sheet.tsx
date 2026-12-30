"use client";

import { useActionState, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PenLine } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { MarkdownContent } from "@/components/markdown-content";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { signPortalAgreementAction, type PortalSignState } from "./sign-action";

type PortalAgreementSignSheetProps = {
  documentId: string;
  title: string;
  bodyMarkdown: string;
  activeVersion: number;
  studentId: string;
  studentName: string;
};

// Digital signing: opens a focused sheet with the full current document text
// and version, then records the typed name against that exact version. If the
// document changes while the sheet is open the action rejects the signature
// and asks the member to review the new version.
export function PortalAgreementSignSheet({
  documentId,
  title,
  bodyMarkdown,
  activeVersion,
  studentId,
  studentName,
}: PortalAgreementSignSheetProps) {
  const translate = useTranslations("Portal.sign");
  const [open, setOpen] = useState(false);
  const handleSigned = useCallback(() => setOpen(false), []);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" size="sm">
          <PenLine className="size-4" aria-hidden="true" />
          {translate("open")}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle dir="auto">
            {translate("sheetTitle", { document: title })}
          </SheetTitle>
          <SheetDescription>
            {translate("sheetDescription", {
              version: activeVersion,
              student: studentName,
            })}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-4">
          <div className="bg-muted/30 rounded-lg border p-4">
            <MarkdownContent markdown={bodyMarkdown} />
          </div>
          <AgreementSignFormBody
            key={`${open ? "open" : "closed"}-${activeVersion}`}
            documentId={documentId}
            title={title}
            activeVersion={activeVersion}
            studentId={studentId}
            onSigned={handleSigned}
          />
          <p className="text-muted-foreground text-xs">
            {translate("auditNote")}
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function AgreementSignFormBody({
  documentId,
  title,
  activeVersion,
  studentId,
  onSigned,
}: {
  documentId: string;
  title: string;
  activeVersion: number;
  studentId: string;
  onSigned: () => void;
}) {
  const translate = useTranslations("Portal.sign");
  const router = useRouter();
  const [state, formAction, isPending] = useActionState<
    PortalSignState,
    FormData
  >(signPortalAgreementAction, undefined);
  useActionFeedback(state);
  const closeSheet = useSheetPendingClose(onSigned, isPending);

  useEffect(() => {
    if (state?.ok) {
      closeSheet();
    }
  }, [state, closeSheet]);

  useEffect(() => {
    if (state && !state.ok && state.code === "versionChanged") {
      router.refresh();
    }
  }, [state, router]);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="documentId" value={documentId} />
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="activeVersion" value={activeVersion} />
      <label className="flex items-start gap-2 text-sm">
        <Checkbox name="confirmed" required className="mt-0.5" />
        <span>{translate("confirmation")}</span>
      </label>
      <FormField
        label={translate("nameLabel")}
        htmlFor={`signer-${documentId}`}
        helpText={translate("nameHelp")}
      >
        <Input
          id={`signer-${documentId}`}
          name="signedByName"
          dir="auto"
          required
          maxLength={60}
          placeholder={translate("namePlaceholder")}
        />
      </FormField>
      {state && !state.ok ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.message}
        </p>
      ) : null}
      <SheetFooter className="border-border/60 mt-2 flex-row justify-end gap-2 border-t px-0 pt-4">
        <SheetClose asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
          >
            {translate("cancel")}
          </Button>
        </SheetClose>
        <SubmitButton
          type="submit"
          size="sm"
          pending={isPending}
          icon={<PenLine className="size-4" aria-hidden="true" />}
        >
          {isPending
            ? translate("submitting")
            : translate("submitAgreement", { document: title })}
        </SubmitButton>
      </SheetFooter>
    </ActionForm>
  );
}
