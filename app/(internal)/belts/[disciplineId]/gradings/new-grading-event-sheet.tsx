"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import {
  createGradingEventAction,
  type GradingActionState,
} from "@/lib/actions/gradings";

type NewGradingEventSheetProps = {
  disciplineId: string;
  disciplineName: string;
  locations: { id: string; name: string }[];
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function NewGradingEventSheet({
  disciplineId,
  disciplineName,
  locations,
}: NewGradingEventSheetProps) {
  const translate = useTranslations("Belts.gradings");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();
  const [state, formAction, isPending] = useActionState<
    GradingActionState,
    FormData
  >(createGradingEventAction, undefined);
  useActionFeedback(state);

  return (
    <>
      <Button type="button" ref={triggerRef} onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" className="size-4" />
        {translate("newGrading")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>
              {translate("sheet.newTitle", { name: disciplineName })}
            </SheetTitle>
            <SheetDescription>
              {translate("sheet.description")}
            </SheetDescription>
          </SheetHeader>
          <form
            key={open ? "open" : "closed"}
            action={formAction}
            className="flex flex-1 flex-col gap-4 px-4"
          >
            <input type="hidden" name="disciplineId" value={disciplineId} />
            <FormField label={translate("sheet.name")} htmlFor="grading-name">
              <Input
                id="grading-name"
                name="name"
                required
                maxLength={80}
                defaultValue={translate("sheet.nameDefault", {
                  name: disciplineName,
                })}
              />
            </FormField>
            <FormField label={translate("sheet.date")} htmlFor="grading-date">
              <Input
                id="grading-date"
                name="date"
                type="date"
                required
                defaultValue={todayIso()}
              />
            </FormField>
            {locations.length > 0 ? (
              <FormField
                label={translate("sheet.location")}
                htmlFor="grading-location"
              >
                {(controlProps) => (
                  <Select name="locationId">
                    <SelectTrigger {...controlProps}>
                      <SelectValue
                        placeholder={translate("sheet.noLocation")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((location) => (
                        <SelectItem key={location.id} value={location.id}>
                          {location.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </FormField>
            ) : null}
            <FormField label={translate("sheet.notes")} htmlFor="grading-notes">
              <Textarea id="grading-notes" name="notes" rows={2} />
            </FormField>
            {state && "error" in state ? (
              <p className="text-destructive-text text-sm" role="alert">
                {state.error}
              </p>
            ) : null}
            <SheetFooter className="px-0">
              <SubmitButton
                pending={isPending}
                disabled={isPending}
                icon={<Plus aria-hidden="true" className="size-4" />}
              >
                {isPending
                  ? translate("sheet.creating")
                  : translate("sheet.create")}
              </SubmitButton>
              <Button type="button" variant="outline" onClick={close}>
                <X aria-hidden="true" className="size-4" />
                {translate("sheet.cancel")}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
