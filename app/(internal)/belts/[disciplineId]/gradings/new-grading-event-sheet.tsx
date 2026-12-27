"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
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
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import {
  createGradingEventAction,
  type GradingActionState,
} from "@/lib/actions/gradings";
import { localCalendarDateIso } from "@/lib/calendar-date";

type NewGradingEventSheetProps = {
  disciplineId: string;
  disciplineName: string;
  locations: { id: string; name: string }[];
};

function todayIso(): string {
  return localCalendarDateIso();
}

function NewGradingEventForm({
  disciplineId,
  disciplineName,
  locations,
  onClose,
}: NewGradingEventSheetProps & { onClose: () => void }) {
  const translate = useTranslations("Belts.gradings");
  const [state, formAction, isPending] = useActionState<
    GradingActionState,
    FormData
  >(createGradingEventAction, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <input type="hidden" name="disciplineId" value={disciplineId} />
      <FormField label={translate("sheet.name")} htmlFor="grading-name">
        <Input
          id="grading-name"
          name="name"
          dir="auto"
          required
          maxLength={80}
          defaultValue={translate("sheet.nameDefault", {
            name: disciplineName,
          })}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("sheet.date")} htmlFor="grading-date">
          <Input
            id="grading-date"
            name="date"
            type="date"
            required
            defaultValue={todayIso()}
          />
        </FormField>
        <FormField label={translate("sheet.time")} htmlFor="grading-time">
          <Input id="grading-time" name="time" type="time" />
        </FormField>
      </div>
      {locations.length > 0 ? (
        <FormField
          label={translate("sheet.location")}
          htmlFor="grading-location"
        >
          {(controlProps) => (
            <Select name="locationId">
              <SelectTrigger {...controlProps}>
                <SelectValue placeholder={translate("sheet.noLocation")} />
              </SelectTrigger>
              <SelectContent>
                {locations.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    <span dir="auto">{location.name}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
      ) : null}
      <FormField label={translate("sheet.notes")} htmlFor="grading-notes">
        <Textarea id="grading-notes" name="notes" dir="auto" rows={2} />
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
          {isPending ? translate("sheet.creating") : translate("sheet.create")}
        </SubmitButton>
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translate("sheet.cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

export function NewGradingEventSheet({
  disciplineId,
  disciplineName,
  locations,
}: NewGradingEventSheetProps) {
  const translate = useTranslations("Belts.gradings");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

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
          <NewGradingEventForm
            key={`${open ? "open" : "closed"}:${disciplineId}`}
            disciplineId={disciplineId}
            disciplineName={disciplineName}
            locations={locations}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
