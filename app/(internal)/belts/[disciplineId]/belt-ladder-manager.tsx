"use client";

import { useCallback, useEffect, useState, useActionState } from "react";
import { useTranslations } from "next-intl";
import { Pencil, Plus, Save, Trash2, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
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
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { SectionCard } from "@/components/section-card";
import {
  createBeltLevelAction,
  deleteBeltLevelAction,
  updateBeltLevelAction,
  type BeltActionState,
} from "@/lib/actions/belts";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { useSheetTriggerFocus } from "@/hooks/use-action-sheet";

export type BeltRangeView = {
  id: string;
  name: string;
  colorHex: string;
  order: number;
  requiredTrainings: number;
};

type EditorTarget = BeltRangeView | "new";

function normalizeHexForPicker(value: string): string {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [r, g, b] = trimmed.slice(1);
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return "#FFFFFF";
}

function BeltFields({
  belt,
  defaultOrder,
}: {
  belt?: BeltRangeView;
  defaultOrder: number;
}) {
  const translate = useTranslations("Belts.ladder");
  const [color, setColor] = useState(belt?.colorHex ?? "#FFFFFF");

  return (
    <>
      <input type="hidden" name="colorHex" value={color} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("name")} htmlFor="belt-name">
          <Input
            id="belt-name"
            name="name"
            dir="auto"
            defaultValue={belt?.name}
            required
            maxLength={40}
          />
        </FormField>
        <div className="grid gap-2">
          <Label htmlFor="belt-color">{translate("colour")}</Label>
          <div className="flex items-center gap-2">
            <input
              id="belt-color"
              type="color"
              value={normalizeHexForPicker(color)}
              onChange={(event) => setColor(event.target.value.toUpperCase())}
              className="border-input h-9 w-14 cursor-pointer rounded border p-1"
              aria-label={translate("colourPalette")}
            />
            <Input
              id="belt-color-hex"
              type="text"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              onBlur={(event) =>
                setColor(normalizeHexForPicker(event.target.value))
              }
              className="w-28 font-mono"
              aria-label={translate("colourHex")}
              pattern="^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$"
              required
            />
          </div>
        </div>
        <FormField label={translate("orderLabel")} htmlFor="belt-order">
          <Input
            id="belt-order"
            name="order"
            type="number"
            min={0}
            max={99}
            defaultValue={belt?.order ?? defaultOrder}
            required
            className="w-24"
          />
        </FormField>
        <FormField
          label={translate("required")}
          htmlFor="belt-required"
          helpText={translate("requiredHint")}
        >
          <Input
            id="belt-required"
            name="requiredTrainings"
            type="number"
            min={0}
            max={9999}
            defaultValue={belt?.requiredTrainings ?? 0}
            required
            className="w-24"
          />
        </FormField>
      </div>
    </>
  );
}

function NewBeltForm({
  disciplineId,
  nextOrder,
  onClose,
}: {
  disciplineId: string;
  nextOrder: number;
  onClose: () => void;
}) {
  const translate = useTranslations("Belts.ladder");
  const [state, formAction, isPending] = useActionState<
    BeltActionState,
    FormData
  >(createBeltLevelAction, undefined);
  useActionFeedback(state);
  const closeSheet = useSheetPendingClose(onClose, isPending);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      closeSheet();
    }
  }, [state, closeSheet]);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <input type="hidden" name="disciplineId" value={disciplineId} />
      <BeltFields defaultOrder={nextOrder} />
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      <SheetFooter className="px-0">
        <SubmitButton
          disabled={isPending}
          pending={isPending}
          icon={<Plus aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("adding") : translate("addSubmit")}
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

function EditBeltForm({
  disciplineId,
  belt,
  onClose,
}: {
  disciplineId: string;
  belt: BeltRangeView;
  onClose: () => void;
}) {
  const translate = useTranslations("Belts.ladder");
  const [state, formAction, isPending] = useActionState<
    BeltActionState,
    FormData
  >(updateBeltLevelAction, undefined);
  useActionFeedback(state);
  const closeSheet = useSheetPendingClose(onClose, isPending);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      closeSheet();
    }
  }, [state, closeSheet]);

  return (
    <div className="flex flex-1 flex-col gap-6 px-4">
      <ActionForm
        id={`edit-belt-${belt.id}`}
        action={formAction}
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="beltLevelId" value={belt.id} />
        <BeltFields belt={belt} defaultOrder={belt.order} />
      </ActionForm>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="mt-auto grid gap-2 border-t pt-4">
        <Label>{translate("danger")}</Label>
        <form id={`delete-belt-${belt.id}`} action={deleteBeltLevelAction}>
          <input type="hidden" name="beltLevelId" value={belt.id} />
          <input type="hidden" name="disciplineId" value={disciplineId} />
          <ConfirmDialog
            title={translate("removeTitle")}
            description={translate("removeDescription", { name: belt.name })}
            confirmLabel={translate("remove")}
            formId={`delete-belt-${belt.id}`}
          >
            <Button type="button" size="sm" variant="destructive">
              <Trash2 aria-hidden="true" className="size-4" />
              {translate("remove")}
            </Button>
          </ConfirmDialog>
        </form>
      </div>

      <SheetFooter className="px-0">
        <SubmitButton
          form={`edit-belt-${belt.id}`}
          disabled={isPending}
          pending={isPending}
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("saving") : translate("save")}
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
    </div>
  );
}

export function BeltLadderManager({
  disciplineId,
  belts,
  canEdit,
}: {
  disciplineId: string;
  belts: BeltRangeView[];
  canEdit: boolean;
}) {
  const translate = useTranslations("Belts.ladder");
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const { rememberTrigger, restoreFocus } = useSheetTriggerFocus();
  const closeEditor = useCallback(() => {
    setEditing(null);
    restoreFocus();
  }, [restoreFocus]);

  const editingBelt =
    editing && editing !== "new"
      ? (belts.find((belt) => belt.id === editing.id) ?? null)
      : null;
  const isOpen = editing === "new" || editingBelt !== null;

  useEffect(() => {
    if (editing !== null && !isOpen) {
      restoreFocus();
    }
  }, [editing, isOpen, restoreFocus]);

  const nextOrder =
    belts.length > 0 ? Math.max(...belts.map((belt) => belt.order)) + 1 : 0;

  return (
    <SectionCard
      title={translate("title")}
      description={translate("description")}
      actions={
        canEdit ? (
          <Button
            size="sm"
            onClick={(event) => {
              rememberTrigger(event.currentTarget);
              setEditing("new");
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {translate("add")}
          </Button>
        ) : undefined
      }
    >
      {belts.length === 0 ? (
        <EmptyState
          icon="belts"
          compact
          title={translate("title")}
          description={translate("empty")}
        />
      ) : (
        <div className="divide-border flex flex-col divide-y rounded-lg border">
          {belts.map((belt) => {
            const rowContent = (
              <>
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="border-border h-4 w-8 shrink-0 rounded-full border"
                    style={{ backgroundColor: belt.colorHex }}
                  />
                  <span className="truncate text-sm font-medium" dir="auto">
                    {belt.name}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {translate("order", { order: belt.order })}
                  </span>
                </div>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge variant="secondary" className="text-xs">
                    {translate("trainings", {
                      count: belt.requiredTrainings,
                    })}
                  </Badge>
                  {canEdit ? (
                    <Pencil
                      aria-hidden="true"
                      className="text-muted-foreground size-4"
                    />
                  ) : null}
                </span>
              </>
            );
            const rowClass =
              "flex items-center justify-between gap-3 p-3 text-start text-sm";
            // Read-only roles get a static row, not a disabled button
            // (hidden, never greyed — see AGENTS.md).
            return canEdit ? (
              <Button
                key={belt.id}
                type="button"
                variant="ghost"
                onClick={(event) => {
                  rememberTrigger(event.currentTarget);
                  setEditing(belt);
                }}
                className={`${rowClass} h-auto w-full rounded-none font-normal whitespace-normal`}
              >
                {rowContent}
              </Button>
            ) : (
              <div key={belt.id} className={rowClass}>
                {rowContent}
              </div>
            );
          })}
        </div>
      )}

      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) closeEditor();
        }}
      >
        {editing === "new" ? (
          <SheetContent className="w-full overflow-y-auto sm:max-w-md">
            <SheetHeader>
              <SheetTitle>{translate("addTitle")}</SheetTitle>
              <SheetDescription>{translate("addDescription")}</SheetDescription>
            </SheetHeader>
            <NewBeltForm
              disciplineId={disciplineId}
              nextOrder={nextOrder}
              onClose={closeEditor}
            />
          </SheetContent>
        ) : editingBelt ? (
          <SheetContent
            key={editingBelt.id}
            className="w-full overflow-y-auto sm:max-w-md"
          >
            <SheetHeader>
              <SheetTitle>{editingBelt.name}</SheetTitle>
              <SheetDescription>
                {translate("editDescription")}
              </SheetDescription>
            </SheetHeader>
            <EditBeltForm
              disciplineId={disciplineId}
              belt={editingBelt}
              onClose={closeEditor}
            />
          </SheetContent>
        ) : null}
      </Sheet>
    </SectionCard>
  );
}
