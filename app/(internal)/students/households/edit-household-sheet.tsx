"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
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

export function EditHouseholdSheet({
  household,
}: {
  household: {
    id: string;
    name: string;
    contactName: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
  };
}) {
  const translate = useTranslations("Students.households");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();
  const [state, formAction, isPending] = useActionState<
    HouseholdActionState,
    FormData
  >(updateHouseholdAction, undefined);
  useActionFeedback(state);

  const saved = state !== undefined && "ok" in state && state.ok;

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        {translate("editButton")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{translate("editTitle")}</SheetTitle>
            <SheetDescription>{translate("editDescription")}</SheetDescription>
          </SheetHeader>
          <ActionForm
            key={open ? "open" : "closed"}
            action={formAction}
            className="flex flex-1 flex-col gap-4 px-4"
          >
            <input type="hidden" name="householdId" value={household.id} />
            <FormField label={translate("name")} htmlFor="edit-household-name">
              <Input
                id="edit-household-name"
                name="name"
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
                maxLength={40}
                defaultValue={household.contactPhone ?? ""}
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
            <SheetFooter>
              {saved ? (
                <Button type="button" onClick={close}>
                  {translate("done")}
                </Button>
              ) : (
                <Button type="submit" disabled={isPending}>
                  {isPending ? translate("saving") : translate("save")}
                </Button>
              )}
              <Button type="button" variant="outline" onClick={close}>
                {translate("cancel")}
              </Button>
            </SheetFooter>
          </ActionForm>
        </SheetContent>
      </Sheet>
    </>
  );
}
