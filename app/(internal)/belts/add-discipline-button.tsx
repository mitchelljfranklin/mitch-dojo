"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Check, Plus, X } from "lucide-react";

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
import { createDisciplineAction } from "@/lib/actions/belts";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";

type BeltActionState =
  { error: string } | { ok: true; message: string } | undefined;

const initialState: BeltActionState = undefined;

function AddDisciplineForm({ onClose }: { onClose: () => void }) {
  const translate = useTranslations("Belts");
  const [state, formAction, isPending] = useActionState<
    BeltActionState,
    FormData
  >(createDisciplineAction, initialState);
  useActionFeedback(state);

  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <FormField label={translate("sheet.name")} htmlFor="discipline-name">
        <Input
          id="discipline-name"
          name="name"
          required
          maxLength={80}
          placeholder={translate("sheet.namePlaceholder")}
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
          <Button type="button" onClick={closeSheet}>
            <Check aria-hidden="true" className="size-4" />
            {translate("sheet.done")}
          </Button>
        ) : (
          <SubmitButton
            disabled={isPending}
            pending={isPending}
            icon={<Plus aria-hidden="true" className="size-4" />}
          >
            {isPending
              ? translate("sheet.creating")
              : translate("sheet.create")}
          </SubmitButton>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translate("sheet.cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

export function AddDisciplineButton() {
  const translate = useTranslations("Belts");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      <Button
        type="button"
        size="sm"
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden="true" className="size-4" />
        {translate("actions.newDiscipline")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{translate("sheet.newTitle")}</SheetTitle>
            <SheetDescription>
              {translate("sheet.newDescription")}
            </SheetDescription>
          </SheetHeader>
          <AddDisciplineForm key={open ? "open" : "closed"} onClose={close} />
        </SheetContent>
      </Sheet>
    </>
  );
}
