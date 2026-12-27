"use client";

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
import { createDisciplineAction } from "@/lib/actions/belts";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";

type BeltActionState =
  { error: string } | { ok: true; message: string } | undefined;

const initialState: BeltActionState = undefined;

export function AddDisciplineButton() {
  const translate = useTranslations("Belts");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();
  const [state, formAction, isPending] = useActionState<
    BeltActionState,
    FormData
  >(createDisciplineAction, initialState);
  useActionFeedback(state);

  // The sheet stays open after a successful save and shows the success
  // message; closing is an explicit user action (event handler, not a
  // setState-in-effect, which the lint rules forbid).
  const saved = state !== undefined && "ok" in state && state.ok;

  return (
    <>
      <Button size="sm" ref={triggerRef} onClick={() => setOpen(true)}>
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
          <form action={formAction} className="flex flex-1 flex-col gap-4 px-4">
            <FormField
              label={translate("sheet.name")}
              htmlFor="discipline-name"
            >
              <Input
                id="discipline-name"
                name="name"
                required
                maxLength={80}
                placeholder={translate("sheet.namePlaceholder")}
              />
            </FormField>
            {state && "error" in state ? (
              <p className="text-destructive-text px-4 text-sm" role="alert">
                {state.error}
              </p>
            ) : null}
            {saved && state && "message" in state ? (
              <p className="text-success-text px-4 text-sm" role="status">
                {state.message}
              </p>
            ) : null}
            <SheetFooter className="px-4">
              {saved ? (
                <Button type="button" onClick={close}>
                  {translate("sheet.done")}
                </Button>
              ) : (
                <Button type="submit" disabled={isPending}>
                  {isPending
                    ? translate("sheet.creating")
                    : translate("sheet.create")}
                </Button>
              )}
              <Button type="button" variant="outline" onClick={close}>
                {translate("sheet.cancel")}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
