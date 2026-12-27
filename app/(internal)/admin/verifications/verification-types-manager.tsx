"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  Ban,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { ActionForm } from "@/components/action-form";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import {
  createVerificationTypeAction,
  deleteVerificationTypeAction,
  toggleVerificationTypeAction,
  updateVerificationTypeAction,
  type VerificationActionState,
} from "@/lib/actions/verifications";

export type VerificationTypeView = {
  id: string;
  name: string;
  description: string | null;
  required: boolean;
  requiresExpiry: boolean;
  defaultValidityMonths: number | null;
  isActive: boolean;
  recordCount: number;
};

function TypeForm({
  type,
  onClose,
}: {
  type?: VerificationTypeView;
  onClose: () => void;
}) {
  const translate = useTranslations("Admin.verifications");
  const translateCommon = useTranslations("Common");
  const action = type
    ? updateVerificationTypeAction
    : createVerificationTypeAction;
  const [state, formAction, isPending] = useActionState<
    VerificationActionState,
    FormData
  >(action, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const idPrefix = type ? `edit-${type.id}` : "new";

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      {type ? <input type="hidden" name="typeId" value={type.id} /> : null}
      <FormField label={translate("sheet.name")} htmlFor={`${idPrefix}-name`}>
        <Input
          id={`${idPrefix}-name`}
          name="name"
          dir="auto"
          required
          maxLength={80}
          defaultValue={type?.name}
          placeholder={translate("sheet.namePlaceholder")}
        />
      </FormField>
      <FormField
        label={translate("sheet.descriptionLabel")}
        htmlFor={`${idPrefix}-description`}
      >
        <Textarea
          id={`${idPrefix}-description`}
          name="description"
          dir="auto"
          rows={2}
          defaultValue={type?.description ?? ""}
        />
      </FormField>
      <FormField
        label={translate("sheet.validity")}
        htmlFor={`${idPrefix}-validity`}
      >
        <Input
          id={`${idPrefix}-validity`}
          name="defaultValidityMonths"
          type="number"
          min={1}
          max={120}
          placeholder={translate("sheet.validityPlaceholder")}
          defaultValue={type?.defaultValidityMonths ?? ""}
        />
      </FormField>
      <div className="flex flex-col gap-3">
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox name="required" defaultChecked={type?.required} />
          {translate("sheet.requiredCheckbox")}
        </label>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="requiresExpiry"
            defaultChecked={type?.requiresExpiry}
          />
          {translate("sheet.expiryCheckbox")}
        </label>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="isActive"
            defaultChecked={type ? type.isActive : true}
          />
          {translate("sheet.activeCheckbox")}
        </label>
      </div>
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
          <Button type="button" onClick={onClose}>
            <Check aria-hidden="true" className="size-4" />
            {translate("sheet.done")}
          </Button>
        ) : (
          <SubmitButton
            type="submit"
            pending={isPending}
            disabled={isPending}
            icon={
              type ? (
                <Save aria-hidden="true" className="size-4" />
              ) : (
                <Plus aria-hidden="true" className="size-4" />
              )
            }
          >
            {isPending
              ? translate("sheet.saving")
              : type
                ? translate("sheet.saveChanges")
                : translate("sheet.create")}
          </SubmitButton>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translateCommon("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

function TypeSheet({
  type,
  trigger,
}: {
  type?: VerificationTypeView;
  trigger: (
    open: () => void,
    triggerRef: React.RefObject<HTMLButtonElement | null>,
  ) => React.ReactNode;
}) {
  const translate = useTranslations("Admin.verifications");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  return (
    <>
      {trigger(() => setOpen(true), triggerRef)}
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>
              {type
                ? translate("sheet.editTitle")
                : translate("sheet.newTitle")}
            </SheetTitle>
            <SheetDescription>
              {translate("sheet.description")}
            </SheetDescription>
          </SheetHeader>
          <TypeForm
            key={`${open ? "open" : "closed"}:${type?.id ?? "new"}`}
            type={type}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}

export function VerificationTypesManager({
  types,
}: {
  types: VerificationTypeView[];
}) {
  const translate = useTranslations("Admin.verifications");
  const translateCommon = useTranslations("Common");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <TypeSheet
          trigger={(open, ref) => (
            <Button ref={ref} onClick={open}>
              <Plus aria-hidden="true" className="size-4" />
              {translate("newType")}
            </Button>
          )}
        />
      </div>

      {types.length === 0 ? (
        <EmptyState
          compact
          icon="compliance"
          title={translate("empty")}
          description={translate("sheet.description")}
        />
      ) : (
        <div className="border-border/60 flex flex-col divide-y rounded-lg border">
          {types.map((type) => (
            <div
              key={type.id}
              className="flex flex-wrap items-center justify-between gap-2 p-3"
            >
              <div className="flex min-w-0 flex-col">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span dir="auto">{type.name}</span>
                  {type.required ? (
                    <Badge variant="secondary" className="text-xs">
                      {translate("required")}
                    </Badge>
                  ) : null}
                  {type.requiresExpiry ? (
                    <Badge variant="outline" className="text-xs">
                      {translate("expiry")}
                    </Badge>
                  ) : null}
                  {type.isActive ? null : (
                    <Badge variant="outline" className="text-xs">
                      {translate("inactive")}
                    </Badge>
                  )}
                </span>
                <span className="text-muted-foreground text-xs" dir="auto">
                  {translate("recordCount", { count: type.recordCount })}
                  {type.description ? ` · ${type.description}` : ""}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <TypeSheet
                  type={type}
                  trigger={(open, ref) => (
                    <Button
                      variant="outline"
                      size="sm"
                      ref={ref}
                      onClick={open}
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                      {translate("edit")}
                    </Button>
                  )}
                />
                <form action={toggleVerificationTypeAction}>
                  <input type="hidden" name="typeId" value={type.id} />
                  <input
                    type="hidden"
                    name="isActive"
                    value={type.isActive ? "false" : "true"}
                  />
                  <SubmitButton
                    type="submit"
                    variant="ghost"
                    size="sm"
                    icon={
                      type.isActive ? (
                        <Ban aria-hidden="true" className="size-4" />
                      ) : (
                        <CheckCircle2 aria-hidden="true" className="size-4" />
                      )
                    }
                  >
                    {type.isActive ? translate("disable") : translate("enable")}
                  </SubmitButton>
                </form>
                {type.recordCount === 0 ? (
                  <form
                    id={`delete-verification-type-${type.id}`}
                    action={deleteVerificationTypeAction}
                  >
                    <input type="hidden" name="typeId" value={type.id} />
                    <ConfirmDialog
                      title={translate("deleteTitle")}
                      description={translate("deleteConfirm", {
                        name: type.name,
                      })}
                      formId={`delete-verification-type-${type.id}`}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive-text"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                        {translateCommon("delete")}
                      </Button>
                    </ConfirmDialog>
                  </form>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
