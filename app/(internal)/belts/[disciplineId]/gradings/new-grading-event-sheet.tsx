"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Plus, Users, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { InfoCallout } from "@/components/info-callout";
import { Badge } from "@/components/ui/badge";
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
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import {
  createGradingEventAction,
  type GradingActionState,
} from "@/lib/actions/gradings";
import { localCalendarDateIso } from "@/lib/calendar-date";

export type NewGradingCandidate = {
  studentId: string;
  name: string;
  currentBeltName: string | null;
  nextBeltName: string;
  trainingsTotal: number;
  requiredTrainings: number | null;
};

type NewGradingEventSheetProps = {
  disciplineId: string;
  disciplineName: string;
  locations: { id: string; name: string }[];
  candidates: NewGradingCandidate[];
};

function todayIso(): string {
  return localCalendarDateIso();
}

function NewGradingEventForm({
  disciplineId,
  disciplineName,
  locations,
  candidates,
  onClose,
}: NewGradingEventSheetProps & { onClose: () => void }) {
  const translate = useTranslations("Belts.gradings");
  const [state, formAction, isPending] = useActionState<
    GradingActionState,
    FormData
  >(createGradingEventAction, undefined);
  useActionFeedback(state);
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const hasEligible = candidates.length > 0;

  return (
    <ActionForm
      action={formAction}
      className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
    >
      <input type="hidden" name="disciplineId" value={disciplineId} />
      <FormField
        label={translate("sheet.name")}
        htmlFor="grading-name"
        helpText={translate("sheet.nameHint")}
      >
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
        <FormField
          label={translate("sheet.date")}
          htmlFor="grading-date"
          helpText={translate("sheet.dateHint")}
        >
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
      <FormField
        label={translate("sheet.location")}
        htmlFor="grading-location"
        helpText={translate("sheet.locationHint")}
      >
        {(controlProps) => (
          <Select name="locationId" defaultValue="none">
            <SelectTrigger {...controlProps}>
              <SelectValue placeholder={translate("sheet.noLocation")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">
                {translate("sheet.noLocation")}
              </SelectItem>
              {locations.map((location) => (
                <SelectItem key={location.id} value={location.id}>
                  <span dir="auto">{location.name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <FormField
        label={translate("sheet.notes")}
        htmlFor="grading-notes"
        helpText={translate("sheet.notesHint")}
      >
        <Textarea
          id="grading-notes"
          name="notes"
          dir="auto"
          rows={2}
          placeholder={translate("sheet.notesPlaceholder")}
        />
      </FormField>

      {hasEligible ? (
        <>
          <InfoCallout
            tone="info"
            title={translate("sheet.snapshotTitle")}
            icon={<Users className="size-4" />}
          >
            {translate("sheet.snapshotBody", { count: candidates.length })}
          </InfoCallout>
          <div className="rounded-xl border">
            <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
              <h3 className="text-sm font-medium">
                {translate("sheet.eligibleTitle")}
              </h3>
              <span className="text-muted-foreground text-xs">
                {translate("sheet.eligibleSnapshotNote")}
              </span>
            </div>
            <ul className="max-h-56 divide-y overflow-y-auto">
              {candidates.map((candidate) => (
                <li
                  key={candidate.studentId}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium" dir="auto">
                      {candidate.name}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {candidate.currentBeltName ?? translate("sheet.unranked")}{" "}
                      → {candidate.nextBeltName} ·{" "}
                      {candidate.requiredTrainings !== null
                        ? translate("sheet.trainingsRatio", {
                            current: candidate.trainingsTotal,
                            required: candidate.requiredTrainings,
                          })
                        : translate("sheet.trainingsCount", {
                            current: candidate.trainingsTotal,
                          })}
                    </p>
                  </div>
                  <Badge
                    variant="secondary"
                    className="bg-success/10 text-success-text shrink-0"
                  >
                    {translate("sheet.eligible")}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <InfoCallout tone="warning" title={translate("sheet.noEligibleTitle")}>
          <p>{translate("sheet.noEligibleBody")}</p>
          <Button asChild variant="outline" size="sm" className="mt-3">
            <Link href={`/belts/${disciplineId}?tab=progress`}>
              <ArrowRight
                aria-hidden="true"
                className="size-4 rtl:rotate-180"
              />
              {translate("sheet.reviewProgression")}
            </Link>
          </Button>
        </InfoCallout>
      )}

      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      <div className="bg-background sticky bottom-0 mt-auto flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translate("sheet.cancel")}
        </Button>
        <SubmitButton
          pending={isPending}
          disabled={isPending || !hasEligible}
          icon={<Plus aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("sheet.creating") : translate("sheet.create")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function NewGradingEventSheet({
  disciplineId,
  disciplineName,
  locations,
  candidates,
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
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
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
            candidates={candidates}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
