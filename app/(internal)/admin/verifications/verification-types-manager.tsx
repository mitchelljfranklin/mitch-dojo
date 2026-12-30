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
import { TableFrame } from "@/components/data-table-shell";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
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
  sortOrder: number;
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
  const closeSheet = useSheetPendingClose(onClose, isPending);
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
        helpText={translate("sheet.validityHint")}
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
      <FormField
        label={translate("sheet.sortOrder")}
        htmlFor={`${idPrefix}-sort-order`}
        helpText={translate("sheet.sortOrderHint")}
      >
        <Input
          id={`${idPrefix}-sort-order`}
          name="sortOrder"
          type="number"
          min={0}
          max={9999}
          defaultValue={type?.sortOrder ?? ""}
          placeholder="0"
        />
      </FormField>
      <div className="flex flex-col gap-3">
        <div className="grid gap-1">
          <label className="flex w-fit items-center gap-2 text-sm">
            <Checkbox name="required" defaultChecked={type?.required} />
            {translate("sheet.requiredCheckbox")}
          </label>
          <p className="text-muted-foreground ms-6 text-xs">
            {translate("sheet.requiredHint")}
          </p>
        </div>
        <div className="grid gap-1">
          <label className="flex w-fit items-center gap-2 text-sm">
            <Checkbox
              name="requiresExpiry"
              defaultChecked={type?.requiresExpiry}
            />
            {translate("sheet.expiryCheckbox")}
          </label>
          <p className="text-muted-foreground ms-6 text-xs">
            {translate("sheet.expiryHint")}
          </p>
        </div>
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
      <SheetFooter className="bg-card/95 sticky bottom-0 z-10 -mx-4 mt-auto border-t px-4 py-3 backdrop-blur">
        {saved ? (
          <Button type="button" onClick={closeSheet}>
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
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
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
        <TableFrame embedded>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{translate("columns.type")}</TableHead>
                <TableHead>{translate("columns.required")}</TableHead>
                <TableHead>{translate("columns.expiry")}</TableHead>
                <TableHead>{translate("columns.validity")}</TableHead>
                <TableHead className="text-end">
                  {translate("columns.records")}
                </TableHead>
                <TableHead>{translate("columns.status")}</TableHead>
                <TableHead className="text-end">
                  {translate("columns.order")}
                </TableHead>
                <TableHead className="text-end">
                  {translate("columns.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {types.map((type) => (
                <TableRow key={type.id}>
                  <TableCell>
                    <div className="flex min-w-0 flex-col">
                      <span className="font-medium" dir="auto">
                        {type.name}
                      </span>
                      {type.description ? (
                        <span
                          className="text-muted-foreground text-xs"
                          dir="auto"
                        >
                          {type.description}
                        </span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      className={
                        type.required
                          ? "bg-info/10 text-info-text"
                          : "bg-muted text-muted-foreground"
                      }
                    >
                      {type.required ? translate("yes") : translate("no")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {type.requiresExpiry ? translate("yes") : translate("no")}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {type.defaultValidityMonths === null
                      ? translate("validityNotSet")
                      : translate("validityValue", {
                          months: type.defaultValidityMonths,
                        })}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {type.recordCount}
                  </TableCell>
                  <TableCell>
                    <Badge
                      className={
                        type.isActive
                          ? "bg-success/10 text-success-text"
                          : "bg-muted text-muted-foreground"
                      }
                    >
                      {type.isActive
                        ? translate("active")
                        : translate("inactive")}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {type.sortOrder}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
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
                              <CheckCircle2
                                aria-hidden="true"
                                className="size-4"
                              />
                            )
                          }
                        >
                          {type.isActive
                            ? translate("disable")
                            : translate("enable")}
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
                      ) : (
                        <span className="text-muted-foreground inline-flex max-w-56 items-start gap-1 px-1.5 text-xs">
                          <Ban
                            aria-hidden="true"
                            className="mt-0.5 size-3.5 shrink-0"
                          />
                          {translate("deleteBlockedHint", {
                            count: type.recordCount,
                          })}
                        </span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableFrame>
      )}
    </div>
  );
}
