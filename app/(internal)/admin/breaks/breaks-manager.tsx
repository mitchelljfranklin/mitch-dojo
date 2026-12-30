"use client";

import { useCallback, useEffect, useState } from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight, Plus, Save, Trash2, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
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
  previewCalendarBreakImpactAction,
  updateCalendarBreakAction,
  type CalendarBreakActionState,
} from "@/lib/actions/location-breaks";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { useSheetTriggerFocus } from "@/hooks/use-action-sheet";
import { cn } from "@/lib/utils";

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
  locationId,
  startDate,
  endDate,
  onLocationChange,
  onStartChange,
  onEndChange,
}: {
  entry?: CalendarBreakView;
  locations: LocationOption[];
  locationId: string;
  startDate: string;
  endDate: string;
  onLocationChange: (value: string) => void;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
}) {
  const translate = useTranslations("Admin.breaks.form");
  return (
    <>
      <FormField label={`${translate("name")} *`} htmlFor="break-name">
        <Input
          id="break-name"
          name="name"
          dir="auto"
          placeholder={translate("namePlaceholder")}
          defaultValue={entry?.name}
          required
          maxLength={80}
        />
      </FormField>

      <FormField label={translate("location")} htmlFor="break-location">
        <select
          id="break-location"
          name="locationId"
          value={locationId}
          onChange={(event) => onLocationChange(event.target.value)}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
        >
          <option value="">{translate("allLocations")}</option>
          {locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </select>
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={`${translate("startDate")} *`} htmlFor="break-start">
          <Input
            id="break-start"
            name="startDate"
            type="date"
            value={startDate}
            onChange={(event) => onStartChange(event.target.value)}
            required
          />
        </FormField>
        <FormField label={`${translate("endDate")} *`} htmlFor="break-end">
          <Input
            id="break-end"
            name="endDate"
            type="date"
            value={endDate}
            onChange={(event) => onEndChange(event.target.value)}
            required
          />
        </FormField>
      </div>

      <FormField label={translate("notes")} htmlFor="break-notes">
        <Textarea
          id="break-notes"
          name="notes"
          placeholder={translate("notesPlaceholder")}
          defaultValue={entry?.notes ?? ""}
          maxLength={500}
          rows={3}
        />
      </FormField>
    </>
  );
}

function BreakImpactPreview({
  breakId,
  locationId,
  startDate,
  endDate,
  cancelledSessionCount,
}: {
  breakId?: string;
  locationId: string;
  startDate: string;
  endDate: string;
  cancelledSessionCount?: number;
}) {
  const translate = useTranslations("Admin.breaks.impact");
  const [impact, setImpact] = useState<{
    sessionsToCancel: number;
    sessionsToRestore: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!startDate || !endDate) return;
    let cancelled = false;
    async function loadImpact() {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      setError(null);
      try {
        const result = await previewCalendarBreakImpactAction({
          breakId: breakId ?? null,
          locationId: locationId || null,
          startDate,
          endDate,
        });
        if (cancelled) return;
        if ("error" in result) {
          setImpact(null);
          setError(result.error);
        } else {
          setImpact(result.impact);
        }
      } catch {
        if (cancelled) return;
        setImpact(null);
        setError(translate("error"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadImpact();
    return () => {
      cancelled = true;
    };
  }, [breakId, locationId, startDate, endDate, translate]);

  return (
    <div className="bg-muted/30 rounded-lg border p-3 text-sm">
      <h3 className="text-sm font-medium">{translate("title")}</h3>
      {!startDate || !endDate ? (
        <p className="text-muted-foreground mt-1 text-xs">
          {translate("hint")}
        </p>
      ) : loading ? (
        <p className="text-muted-foreground mt-1 text-xs" aria-live="polite">
          {translate("calculating")}
        </p>
      ) : error ? (
        <p className="text-destructive-text mt-1 text-xs" role="alert">
          {error}
        </p>
      ) : impact ? (
        <div className="mt-2 flex flex-col gap-1 text-xs">
          {cancelledSessionCount !== undefined ? (
            <p className="text-muted-foreground">
              {translate("currentlyCancelled", {
                count: cancelledSessionCount,
              })}
            </p>
          ) : null}
          {impact.sessionsToCancel > 0 || impact.sessionsToRestore > 0 ? (
            <>
              {impact.sessionsToCancel > 0 ? (
                <p>{translate("cancel", { count: impact.sessionsToCancel })}</p>
              ) : null}
              {impact.sessionsToRestore > 0 ? (
                <p>
                  {translate("restore", { count: impact.sessionsToRestore })}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">{translate("noSessions")}</p>
          )}
          {breakId ? (
            <p className="text-muted-foreground">{translate("editNote")}</p>
          ) : null}
        </div>
      ) : null}
    </div>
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
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const [locationId, setLocationId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      closeSheet();
    }
  }, [state, closeSheet]);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <BreakFields
        locations={locations}
        locationId={locationId}
        startDate={startDate}
        endDate={endDate}
        onLocationChange={setLocationId}
        onStartChange={setStartDate}
        onEndChange={setEndDate}
      />
      <BreakImpactPreview
        locationId={locationId}
        startDate={startDate}
        endDate={endDate}
      />
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      <SheetFooter className="bg-card/95 sticky bottom-0 z-10 -mx-4 mt-auto border-t px-4 py-3 backdrop-blur">
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          icon={<Plus aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("creating") : translate("create")}
        </SubmitButton>
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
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
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const [locationId, setLocationId] = useState(entry.locationId ?? "");
  const [startDate, setStartDate] = useState(entry.startDate);
  const [endDate, setEndDate] = useState(entry.endDate);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      closeSheet();
    }
  }, [state, closeSheet]);

  return (
    <div className="flex flex-1 flex-col gap-4 px-4">
      <ActionForm
        id={`edit-break-${entry.id}`}
        action={formAction}
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="breakId" value={entry.id} />
        <BreakFields
          entry={entry}
          locations={locations}
          locationId={locationId}
          startDate={startDate}
          endDate={endDate}
          onLocationChange={setLocationId}
          onStartChange={setStartDate}
          onEndChange={setEndDate}
        />
      </ActionForm>
      <BreakImpactPreview
        breakId={entry.id}
        locationId={locationId}
        startDate={startDate}
        endDate={endDate}
        cancelledSessionCount={entry.cancelledSessionCount}
      />
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="border-border/60 mt-auto grid gap-2 border-t pt-4">
        <h3 className="text-sm font-medium">{translate("danger.title")}</h3>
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
              <Trash2 aria-hidden="true" className="size-4" />
              {translate("danger.delete")}
            </Button>
          </ConfirmDialog>
        </form>
      </div>

      <SheetFooter className="bg-card/95 sticky bottom-0 z-10 -mx-4 mt-auto border-t px-4 py-3 backdrop-blur">
        <SubmitButton
          pending={isPending}
          type="submit"
          form={`edit-break-${entry.id}`}
          disabled={isPending}
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("form.saving") : translate("form.save")}
        </SubmitButton>
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translate("form.cancel")}
        </Button>
      </SheetFooter>
    </div>
  );
}

function BreakList({
  entries,
  onSelect,
  muted = false,
}: {
  entries: CalendarBreakView[];
  onSelect: (entry: CalendarBreakView, trigger: HTMLButtonElement) => void;
  muted?: boolean;
}) {
  const translate = useTranslations("Admin.breaks.manager");

  return (
    <div className="border-border/60 flex flex-col divide-y rounded-lg border">
      {entries.map((entry) => (
        <button
          key={entry.id}
          type="button"
          onClick={(event) => onSelect(entry, event.currentTarget)}
          className={cn(
            "hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-ring/50 flex flex-wrap items-center justify-between gap-2 p-3 text-start outline-none focus-visible:ring-2",
            muted && "text-muted-foreground",
          )}
        >
          <div className="flex min-w-0 flex-col">
            <span
              className={cn("text-sm font-medium", muted && "font-normal")}
              dir="auto"
            >
              {entry.name}
            </span>
            <span className="text-muted-foreground text-xs">
              {entry.locationName ?? translate("allLocations")} ·{" "}
              {entry.dateRange}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {!muted ? (
              <Badge
                variant="secondary"
                className="bg-info/10 text-info-text border-transparent text-xs"
              >
                {translate("upcomingBadge")}
              </Badge>
            ) : null}
            {entry.cancelledSessionCount > 0 ? (
              <Badge variant="secondary" className="text-xs">
                {translate("cancelledSessions", {
                  count: entry.cancelledSessionCount,
                })}
              </Badge>
            ) : null}
          </div>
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
  const { rememberTrigger, restoreFocus } = useSheetTriggerFocus();
  const closeEditor = useCallback(() => {
    setEditing(null);
    restoreFocus();
  }, [restoreFocus]);
  const openEditor = useCallback(
    (entry: CalendarBreakView, trigger: HTMLButtonElement) => {
      rememberTrigger(trigger);
      setEditing(entry);
    },
    [rememberTrigger],
  );

  const allEntries = [...upcoming, ...past];
  const editingEntry =
    editing && editing !== "new"
      ? (allEntries.find((entry) => entry.id === editing.id) ?? null)
      : null;

  const isOpen = editing === "new" || editingEntry !== null;

  useEffect(() => {
    if (editing !== null && !isOpen) {
      restoreFocus();
    }
  }, [editing, isOpen, restoreFocus]);
  const isEmpty = upcoming.length === 0 && past.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">
          {translate("timezoneHint")}
        </p>
        {isEmpty ? null : (
          <Button
            size="sm"
            onClick={(event) => {
              rememberTrigger(event.currentTarget);
              setEditing("new");
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {translate("new")}
          </Button>
        )}
      </div>

      {isEmpty ? (
        <EmptyState
          compact
          icon="sessions"
          title={translate("empty")}
          description={translate("addDescription")}
          action={
            <Button
              size="sm"
              onClick={(event) => {
                rememberTrigger(event.currentTarget);
                setEditing("new");
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {translate("new")}
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {upcoming.length > 0 ? (
            <div className="flex min-w-0 flex-col gap-2">
              <h3 className="flex items-center gap-2 text-sm font-medium">
                {translate("upcoming")}
                <Badge
                  variant="secondary"
                  className="bg-info/10 text-info-text border-transparent text-xs"
                >
                  {upcoming.length}
                </Badge>
              </h3>
              <BreakList entries={upcoming} onSelect={openEditor} />
            </div>
          ) : null}
          {past.length > 0 ? (
            <details className="group">
              <summary className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex cursor-pointer list-none items-center gap-2 rounded-md text-sm font-medium outline-none focus-visible:ring-2">
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 transition-transform group-open:rotate-90 rtl:rotate-180 rtl:group-open:rotate-90"
                />
                {translate("pastCount", { count: past.length })}
              </summary>
              <div className="mt-2">
                <BreakList entries={past} onSelect={openEditor} muted />
              </div>
            </details>
          ) : null}
        </div>
      )}

      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) closeEditor();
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
              onClose={closeEditor}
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
              onClose={closeEditor}
            />
          </SheetContent>
        ) : null}
      </Sheet>
    </div>
  );
}
