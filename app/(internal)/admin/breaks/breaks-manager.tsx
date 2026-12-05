"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  createCalendarBreakAction,
  deleteCalendarBreakAction,
  updateCalendarBreakAction,
  type CalendarBreakActionState,
} from "@/lib/actions/location-breaks";
import { useActionFeedback } from "@/hooks/use-action-feedback";

export type CalendarBreakView = {
  id: string;
  name: string;
  locationId: string | null;
  locationName: string | null;
  dateRange: string;
  startDate: string;
  endDate: string;
  notes: string | null;
  cancelledSessionCount: number;
};

type LocationOption = { id: string; name: string };

type EditorTarget = CalendarBreakView | "new";

const initialState: CalendarBreakActionState = undefined;

function BreakFields({
  entry,
  locations,
}: {
  entry?: CalendarBreakView;
  locations: LocationOption[];
}) {
  const translate = useTranslations("Admin.breaks.form");
  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor="break-name">{translate("name")}</Label>
        <Input
          id="break-name"
          name="name"
          placeholder={translate("namePlaceholder")}
          defaultValue={entry?.name}
          required
          maxLength={80}
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="break-location">{translate("location")}</Label>
        <select
          id="break-location"
          name="locationId"
          defaultValue={entry?.locationId ?? ""}
          className="border-input bg-background h-9 rounded-md border px-3 text-sm"
        >
          <option value="">{translate("allLocations")}</option>
          {locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="break-start">{translate("startDate")}</Label>
          <Input
            id="break-start"
            name="startDate"
            type="date"
            defaultValue={entry?.startDate}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="break-end">{translate("endDate")}</Label>
          <Input
            id="break-end"
            name="endDate"
            type="date"
            defaultValue={entry?.endDate}
            required
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="break-notes">{translate("notes")}</Label>
        <textarea
          id="break-notes"
          name="notes"
          placeholder={translate("notesPlaceholder")}
          defaultValue={entry?.notes ?? ""}
          maxLength={500}
          rows={3}
          className="border-input bg-background rounded-md border px-3 py-2 text-sm"
        />
      </div>
    </>
  );
}

function NewBreakForm({
  locations,
  onClose,
}: {
  locations: LocationOption[];
  onClose: () => void;
}) {
  const translate = useTranslations("Admin.breaks.form");
  const [state, formAction, isPending] = useActionState(
    createCalendarBreakAction,
    initialState,
  );
  useActionFeedback(state);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      onClose();
    }
  }, [state, onClose]);

  return (
    <form action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <BreakFields locations={locations} />
      {state && "error" in state ? (
        <p className="text-destructive text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      <SheetFooter className="px-4">
        <Button type="submit" disabled={isPending}>
          {isPending ? translate("creating") : translate("create")}
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </form>
  );
}

function EditBreakForm({
  entry,
  locations,
  onClose,
}: {
  entry: CalendarBreakView;
  locations: LocationOption[];
  onClose: () => void;
}) {
  const translate = useTranslations("Admin.breaks");
  const [state, formAction, isPending] = useActionState(
    updateCalendarBreakAction,
    initialState,
  );
  useActionFeedback(state);

  return (
    <div className="flex flex-1 flex-col gap-4 px-4">
      <form
        id={`edit-break-${entry.id}`}
        action={formAction}
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="breakId" value={entry.id} />
        <BreakFields entry={entry} locations={locations} />
      </form>
      {state && "error" in state ? (
        <p className="text-destructive text-sm" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="mt-auto grid gap-2 border-t pt-4">
        <Label>{translate("danger.title")}</Label>
        <form
          id={`delete-break-${entry.id}`}
          action={deleteCalendarBreakAction}
        >
          <input type="hidden" name="breakId" value={entry.id} />
          <ConfirmDialog
            title={translate("danger.deleteTitle")}
            description={translate("danger.deleteDescription", {
              name: entry.name,
            })}
            confirmLabel={translate("danger.delete")}
            formId={`delete-break-${entry.id}`}
          >
            <Button type="button" size="sm" variant="destructive">
              {translate("danger.delete")}
            </Button>
          </ConfirmDialog>
        </form>
      </div>

      <SheetFooter className="px-0">
        <SubmitButton
          type="submit"
          form={`edit-break-${entry.id}`}
          disabled={isPending}
        >
          {isPending ? translate("form.saving") : translate("form.save")}
        </SubmitButton>
        <Button type="button" variant="outline" onClick={onClose}>
          {translate("form.cancel")}
        </Button>
      </SheetFooter>
    </div>
  );
}

function BreakList({
  entries,
  onSelect,
}: {
  entries: CalendarBreakView[];
  onSelect: (entry: CalendarBreakView) => void;
}) {
  const translate = useTranslations("Admin.breaks.manager");

  return (
    <div className="flex flex-col divide-y rounded-lg border">
      {entries.map((entry) => (
        <button
          key={entry.id}
          type="button"
          onClick={() => onSelect(entry)}
          className="hover:bg-muted/50 flex flex-wrap items-center justify-between gap-2 p-3 text-left"
        >
          <div className="flex min-w-0 flex-col">
            <span className="text-sm font-medium">{entry.name}</span>
            <span className="text-muted-foreground text-xs">
              {entry.locationName ?? translate("allLocations")} ·{" "}
              {entry.dateRange}
            </span>
          </div>
          {entry.cancelledSessionCount > 0 ? (
            <Badge variant="secondary" className="text-xs">
              {translate("cancelledSessions", {
                count: entry.cancelledSessionCount,
              })}
            </Badge>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function CalendarBreaksManager({
  upcoming,
  past,
  locations,
}: {
  upcoming: CalendarBreakView[];
  past: CalendarBreakView[];
  locations: LocationOption[];
}) {
  const translate = useTranslations("Admin.breaks.manager");
  const [editing, setEditing] = useState<EditorTarget | null>(null);

  const allEntries = [...upcoming, ...past];
  const editingEntry =
    editing && editing !== "new"
      ? (allEntries.find((entry) => entry.id === editing.id) ?? null)
      : null;

  const isOpen = editing === "new" || editingEntry !== null;
  const isEmpty = upcoming.length === 0 && past.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">
          {translate("timezoneHint")}
        </p>
        <Button size="sm" onClick={() => setEditing("new")}>
          {translate("new")}
        </Button>
      </div>

      {isEmpty ? (
        <p className="text-muted-foreground text-sm">{translate("empty")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {upcoming.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h2 className="text-sm font-medium">{translate("upcoming")}</h2>
              <BreakList entries={upcoming} onSelect={setEditing} />
            </div>
          ) : null}
          {past.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h2 className="text-sm font-medium">{translate("past")}</h2>
              <BreakList entries={past} onSelect={setEditing} />
            </div>
          ) : null}
        </div>
      )}

      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        {editing === "new" ? (
          <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
            <SheetHeader>
              <SheetTitle>{translate("addTitle")}</SheetTitle>
              <SheetDescription>{translate("addDescription")}</SheetDescription>
            </SheetHeader>
            <NewBreakForm
              key="new"
              locations={locations}
              onClose={() => setEditing(null)}
            />
          </SheetContent>
        ) : editingEntry ? (
          <SheetContent
            key={editingEntry.id}
            className="w-full overflow-y-auto sm:max-w-lg"
          >
            <SheetHeader>
              <SheetTitle>{editingEntry.name}</SheetTitle>
              <SheetDescription>
                {editingEntry.locationName ?? translate("allLocations")} ·{" "}
                {editingEntry.dateRange}
              </SheetDescription>
            </SheetHeader>
            <EditBreakForm
              entry={editingEntry}
              locations={locations}
              onClose={() => setEditing(null)}
            />
          </SheetContent>
        ) : null}
      </Sheet>
    </div>
  );
}
