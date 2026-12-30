"use client";

import { useActionState, useCallback, useEffect } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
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
  closeIncidentAction,
  type IncidentCloseState,
} from "@/lib/actions/incidents";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { focusMainContent, useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";

function CloseIncidentForm({
  incidentId,
  onClose,
  onSaved,
}: {
  incidentId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const translate = useTranslations("Incidents.detail.closeSheet");
  const translateCommon = useTranslations("Common");
  const [state, formAction, isPending] = useActionState<
    IncidentCloseState,
    FormData
  >(closeIncidentAction, undefined);
  useActionFeedback(state);
  const saved = state?.ok === true;
  const closeSheet = useSheetPendingClose(onClose, isPending);

  // The server refresh swaps this sheet's trigger for the Reopen form once
  // the incident closes; close explicitly and focus main so focus is not lost
  // when the trigger unmounts.
  useEffect(() => {
    if (saved) onSaved();
  }, [saved, onSaved]);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-4 px-4">
      <input type="hidden" name="incidentId" value={incidentId} />
      <FormField
        label={translate("noteLabel")}
        htmlFor={`closing-note-${incidentId}`}
        helpText={translate("noteHelp")}
      >
        <Textarea
          id={`closing-note-${incidentId}`}
          name="closingNote"
          dir="auto"
          rows={4}
          maxLength={2000}
          required
          placeholder={translate("notePlaceholder")}
        />
      </FormField>
      {state && !state.ok ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.message}
        </p>
      ) : null}
      {saved && state?.message ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <SheetFooter className="px-0">
        {saved ? (
          <Button type="button" onClick={onSaved}>
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {translateCommon("done")}
          </Button>
        ) : (
          <SubmitButton
            type="submit"
            pending={isPending}
            disabled={isPending}
            icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("closing") : translate("submit")}
          </SubmitButton>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translateCommon("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

export function CloseIncidentSheet({
  incidentId,
  incidentTitle,
}: {
  incidentId: string;
  incidentTitle: string;
}) {
  const translate = useTranslations("Incidents.detail.closeSheet");
  const translateDetail = useTranslations("Incidents.detail");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();
  const closeAfterSave = useCallback(() => {
    setOpen(false);
    focusMainContent();
  }, [setOpen]);

  return (
    <>
      <Button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        <CheckCircle2 aria-hidden="true" className="size-4" />
        {translateDetail("close")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{translate("title")}</SheetTitle>
            <SheetDescription>
              {translate("description", { title: incidentTitle })}
            </SheetDescription>
          </SheetHeader>
          <CloseIncidentForm
            key={open ? "open" : "closed"}
            incidentId={incidentId}
            onClose={close}
            onSaved={closeAfterSave}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
