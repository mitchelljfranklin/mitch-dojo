"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Check, Plus, Save, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import {
  createHouseholdAction,
  type HouseholdActionState,
} from "@/lib/actions/households";

function CreateHouseholdForm({ onClose }: { onClose: () => void }) {
  const translate = useTranslations("Students.households");
  const [state, formAction, isPending] = useActionState<
    HouseholdActionState,
    FormData
  >(createHouseholdAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <FormField label={translate("name")} htmlFor="household-name">
        <Input
          id="household-name"
          name="name"
          dir="auto"
          required
          maxLength={80}
          placeholder={translate("namePlaceholder")}
        />
      </FormField>
      <FormField
        label={translate("contactName")}
        htmlFor="household-contact-name"
      >
        <Input
          id="household-contact-name"
          name="contactName"
          dir="auto"
          maxLength={80}
          placeholder={translate("contactPlaceholder")}
        />
      </FormField>
      <FormField
        label={translate("contactEmail")}
        htmlFor="household-contact-email"
      >
        <Input
          id="household-contact-email"
          name="contactEmail"
          type="email"
          dir="auto"
          maxLength={120}
        />
      </FormField>
      <FormField
        label={translate("contactPhone")}
        htmlFor="household-contact-phone"
      >
        <Input
          id="household-contact-phone"
          name="contactPhone"
          type="tel"
          dir="auto"
          maxLength={40}
        />
      </FormField>
      <FormField label={translate("notes")} htmlFor="household-notes">
        <Textarea
          id="household-notes"
          name="notes"
          dir="auto"
          rows={3}
          maxLength={2000}
          placeholder={translate("notesPlaceholder")}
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
            {isPending ? translate("creating") : translate("create")}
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

export function CreateHouseholdSheet() {
  const translate = useTranslations("Students.households");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      <Button ref={triggerRef} onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" className="size-4" />
        {translate("newButton")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{translate("newTitle")}</SheetTitle>
            <SheetDescription>{translate("newDescription")}</SheetDescription>
          </SheetHeader>
          <CreateHouseholdForm key={open ? "open" : "closed"} onClose={close} />
        </SheetContent>
      </Sheet>
    </>
  );
}
