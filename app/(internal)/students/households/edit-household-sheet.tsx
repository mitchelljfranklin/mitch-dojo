"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Check, Pencil, Save, X } from "lucide-react";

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
  updateHouseholdAction,
  type HouseholdActionState,
} from "@/lib/actions/households";

type HouseholdView = {
  id: string;
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  notes: string | null;
};

function EditHouseholdForm({
  household,
  onClose,
}: {
  household: HouseholdView;
  onClose: () => void;
}) {
  const translate = useTranslations("Students.households");
  const [state, formAction, isPending] = useActionState<
    HouseholdActionState,
    FormData
  >(updateHouseholdAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <input type="hidden" name="householdId" value={household.id} />
      <FormField label={translate("name")} htmlFor="edit-household-name">
        <Input
          id="edit-household-name"
          name="name"
          dir="auto"
          required
          maxLength={80}
          defaultValue={household.name}
        />
      </FormField>
      <FormField
        label={translate("contactName")}
        htmlFor="edit-household-contact-name"
      >
        <Input
          id="edit-household-contact-name"
          name="contactName"
          dir="auto"
          maxLength={80}
          defaultValue={household.contactName ?? ""}
        />
      </FormField>
      <FormField
        label={translate("contactEmail")}
        htmlFor="edit-household-contact-email"
      >
        <Input
          id="edit-household-contact-email"
          name="contactEmail"
          type="email"
          dir="auto"
          maxLength={120}
          defaultValue={household.contactEmail ?? ""}
        />
      </FormField>
      <FormField
        label={translate("contactPhone")}
        htmlFor="edit-household-contact-phone"
      >
        <Input
          id="edit-household-contact-phone"
          name="contactPhone"
          type="tel"
          dir="auto"
          maxLength={40}
          defaultValue={household.contactPhone ?? ""}
        />
      </FormField>
      <FormField label={translate("notes")} htmlFor="edit-household-notes">
        <Textarea
          id="edit-household-notes"
          name="notes"
          dir="auto"
          rows={3}
          maxLength={2000}
          defaultValue={household.notes ?? ""}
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
            {isPending ? translate("saving") : translate("save")}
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

export function EditHouseholdSheet({
  household,
}: {
  household: HouseholdView;
}) {
  const translate = useTranslations("Students.households");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        <Pencil aria-hidden="true" className="size-4" />
        {translate("editButton")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{translate("editTitle")}</SheetTitle>
            <SheetDescription>{translate("editDescription")}</SheetDescription>
          </SheetHeader>
          <EditHouseholdForm
            key={`${open ? "open" : "closed"}:${household.id}`}
            household={household}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
