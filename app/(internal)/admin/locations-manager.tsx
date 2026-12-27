"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Plus, RefreshCw, RotateCcw, Save, Trash2, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/empty-state";
import { FilterBar, FilterField } from "@/components/filter-bar";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  createLocationAction,
  deleteLocationAction,
  updateLocationAction,
  regenerateCheckinTokenAction,
  type LocationActionState,
} from "@/lib/actions/locations";
import { CopyLink } from "@/components/copy-link";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { useSheetTriggerFocus } from "@/hooks/use-action-sheet";

export type LocationView = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  sortOrder: number;
  studentCount: number;
  checkinToken: string | null;
};

type EditorTarget = LocationView | "new";

const initialState: LocationActionState = undefined;

function LocationFields({ location }: { location?: LocationView }) {
  const translate = useTranslations("Admin.locations.form");
  return (
    <>
      <FormField label={translate("name")} htmlFor="location-name">
        <Input
          id="location-name"
          name="name"
          dir="auto"
          defaultValue={location?.name}
          required
          maxLength={80}
        />
      </FormField>
      <FormField label={translate("address")} htmlFor="location-address">
        <Input
          id="location-address"
          name="address"
          dir="auto"
          defaultValue={location?.address ?? ""}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("phone")} htmlFor="location-phone">
          <Input
            id="location-phone"
            name="phone"
            defaultValue={location?.phone ?? ""}
          />
        </FormField>
        <FormField label={translate("email")} htmlFor="location-email">
          <Input
            id="location-email"
            name="email"
            type="email"
            defaultValue={location?.email ?? ""}
          />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("sortOrder")} htmlFor="location-sort-order">
          <Input
            id="location-sort-order"
            name="sortOrder"
            type="number"
            min={0}
            max={999}
            defaultValue={location?.sortOrder ?? 0}
          />
        </FormField>
        <label className="flex items-center gap-2 self-end text-sm">
          <Checkbox
            name="isActive"
            defaultChecked={location ? location.isActive : true}
          />
          {translate("active")}
        </label>
      </div>
    </>
  );
}

function NewLocationForm({ onClose }: { onClose: () => void }) {
  const translate = useTranslations("Admin.locations.form");
  const [state, formAction, isPending] = useActionState(
    createLocationAction,
    initialState,
  );
  useActionFeedback(state);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      onClose();
    }
  }, [state, onClose]);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <LocationFields />
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      <SheetFooter className="px-0">
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          icon={<Plus aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("creating") : translate("create")}
        </SubmitButton>
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

function EditLocationForm({
  location,
  onClose,
}: {
  location: LocationView;
  onClose: () => void;
}) {
  const translate = useTranslations("Admin.locations");
  const [state, formAction, isPending] = useActionState(
    updateLocationAction,
    initialState,
  );
  useActionFeedback(state);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      onClose();
    }
  }, [state, onClose]);

  const checkinUrl =
    location.checkinToken && typeof window !== "undefined"
      ? `${window.location.origin}/checkin/${location.checkinToken}`
      : null;

  return (
    <div className="flex flex-1 flex-col gap-6 px-4">
      <ActionForm
        id={`edit-location-${location.id}`}
        action={formAction}
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="locationId" value={location.id} />
        <LocationFields location={location} />
      </ActionForm>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="border-border/60 grid gap-2 border-t pt-4">
        <h3 className="text-sm font-medium">{translate("qr.title")}</h3>
        <p className="text-muted-foreground text-xs">{translate("qr.hint")}</p>
        <div className="flex flex-wrap items-start gap-4">
          <img
            key={location.checkinToken ?? "none"}
            src={`/api/locations/${location.id}/checkin-qr?v=${location.checkinToken ?? ""}`}
            alt={translate("qr.alt", { name: location.name })}
            className="border-border/60 size-32 rounded-md border bg-white p-1"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {checkinUrl ? (
              <CopyLink value={checkinUrl} />
            ) : (
              <p className="text-muted-foreground text-xs">
                {translate("qr.notGenerated")}
              </p>
            )}
            <form
              id={`regenerate-qr-${location.id}`}
              action={regenerateCheckinTokenAction}
            >
              <input type="hidden" name="locationId" value={location.id} />
              <ConfirmDialog
                title={translate("qr.regenerate")}
                description={translate("qr.regenerateHint")}
                confirmLabel={translate("qr.regenerate")}
                formId={`regenerate-qr-${location.id}`}
              >
                <Button type="button" variant="secondary" size="sm">
                  <RefreshCw aria-hidden="true" className="size-4" />
                  {translate("qr.regenerate")}
                </Button>
              </ConfirmDialog>
            </form>
            <p className="text-muted-foreground text-xs">
              {translate("qr.regenerateHint")}
            </p>
          </div>
        </div>
      </div>

      <div className="border-border/60 mt-auto grid gap-2 border-t pt-4">
        <h3 className="text-sm font-medium">{translate("danger.title")}</h3>
        <form
          id={`delete-location-${location.id}`}
          action={deleteLocationAction}
        >
          <input type="hidden" name="locationId" value={location.id} />
          <ConfirmDialog
            title={translate("danger.deleteTitle")}
            description={translate("danger.deleteDescription", {
              name: location.name,
            })}
            confirmLabel={translate("danger.delete")}
            formId={`delete-location-${location.id}`}
          >
            <Button type="button" size="sm" variant="destructive">
              <Trash2 aria-hidden="true" className="size-4" />
              {translate("danger.delete")}
            </Button>
          </ConfirmDialog>
        </form>
      </div>

      <SheetFooter className="px-0">
        <SubmitButton
          pending={isPending}
          type="submit"
          form={`edit-location-${location.id}`}
          disabled={isPending}
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("form.saving") : translate("form.save")}
        </SubmitButton>
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translate("form.cancel")}
        </Button>
      </SheetFooter>
    </div>
  );
}

const LOCATION_FILTER_DEFAULTS: { q: string } = { q: "" };

export function LocationsManager({ locations }: { locations: LocationView[] }) {
  const translate = useTranslations("Admin.locations.manager");
  const { values, setFilter, clearFilters } = useUrlFilters(
    LOCATION_FILTER_DEFAULTS,
    { debounceMs: 250 },
  );
  const query = values.q;
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const { rememberTrigger, restoreFocus } = useSheetTriggerFocus();
  const closeEditor = useCallback(() => {
    setEditing(null);
    restoreFocus();
  }, [restoreFocus]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return locations;
    return locations.filter((location) =>
      location.name.toLowerCase().includes(term),
    );
  }, [locations, query]);

  const editingLocation =
    editing && editing !== "new"
      ? (locations.find((location) => location.id === editing.id) ?? null)
      : null;

  const isOpen = editing === "new" || editingLocation !== null;

  useEffect(() => {
    if (editing !== null && !isOpen) {
      restoreFocus();
    }
  }, [editing, isOpen, restoreFocus]);

  return (
    <div className="flex flex-col gap-4">
      <FilterBar
        embedded
        trailing={
          locations.length > 0 ? (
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
          ) : undefined
        }
      >
        <FilterField
          label={translate("searchAria")}
          htmlFor="locations-search"
          className="w-full max-w-xs"
        >
          <Input
            id="locations-search"
            placeholder={translate("searchPlaceholder")}
            value={query}
            onChange={(event) => setFilter("q", event.target.value)}
          />
        </FilterField>
      </FilterBar>

      {filtered.length === 0 ? (
        locations.length === 0 ? (
          <EmptyState
            compact
            icon="locations"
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
          <EmptyState
            compact
            icon="generic"
            title={translate("noMatch")}
            action={
              <Button size="sm" variant="outline" onClick={clearFilters}>
                <RotateCcw aria-hidden="true" className="size-4" />
                {translate("clearSearch")}
              </Button>
            }
          />
        )
      ) : (
        <div className="border-border/60 flex flex-col divide-y rounded-lg border">
          {filtered.map((location) => (
            <button
              key={location.id}
              type="button"
              onClick={(event) => {
                rememberTrigger(event.currentTarget);
                setEditing(location);
              }}
              className="hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-ring/50 flex flex-wrap items-center justify-between gap-2 p-3 text-start outline-none focus-visible:ring-2"
            >
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-medium" dir="auto">
                  {location.name}
                </span>
                <span className="text-muted-foreground text-xs" dir="auto">
                  {location.address || translate("noAddress")}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary" className="text-xs">
                  {translate("studentCount", {
                    count: location.studentCount,
                  })}
                </Badge>
                {location.isActive ? null : (
                  <Badge variant="outline" className="text-xs">
                    {translate("inactive")}
                  </Badge>
                )}
              </div>
            </button>
          ))}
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
            <NewLocationForm onClose={closeEditor} />
          </SheetContent>
        ) : editingLocation ? (
          <SheetContent
            key={editingLocation.id}
            className="w-full overflow-y-auto sm:max-w-lg"
          >
            <SheetHeader>
              <SheetTitle>{editingLocation.name}</SheetTitle>
              <SheetDescription>
                {translate("assigned", {
                  count: editingLocation.studentCount,
                })}
              </SheetDescription>
            </SheetHeader>
            <EditLocationForm
              location={editingLocation}
              onClose={closeEditor}
            />
          </SheetContent>
        ) : null}
      </Sheet>
    </div>
  );
}
