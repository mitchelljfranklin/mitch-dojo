"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Pencil, Save, UserPlus, Users, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import {
  updateHouseholdAction,
  type HouseholdActionState,
} from "@/lib/actions/households";

import {
  HouseholdInheritanceCallout,
  HouseholdMembersField,
  type HouseholdStudentOptionView,
} from "./household-members-field";
import { SendPortalLinkButton } from "./send-portal-link-button";

type HouseholdView = {
  id: string;
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  notes: string | null;
  studentIds: string[];
};

function EditHouseholdForm({
  household,
  students,
  canCreate,
  canSendPortalLink,
  onClose,
}: {
  household: HouseholdView;
  students: HouseholdStudentOptionView[];
  canCreate: boolean;
  canSendPortalLink: boolean;
  onClose: () => void;
}) {
  const translate = useTranslations("Students.households");
  const [state, formAction, isPending] = useActionState<
    HouseholdActionState,
    FormData
  >(updateHouseholdAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(
    household.studentIds,
  );
  const fieldErrors = state && "error" in state ? state.fieldErrors : undefined;

  if (saved) {
    return (
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
        <p className="text-success-text text-sm" role="status">
          {state && "message" in state ? state.message : ""}
        </p>
        <div className="bg-muted/30 flex flex-col gap-2 rounded-xl border p-3 text-sm">
          {canSendPortalLink ? (
            <>
              <p className="font-medium">{translate("portalAccessTitle")}</p>
              <p className="text-muted-foreground text-xs">
                {translate("portalAccessBody")}
              </p>
            </>
          ) : null}
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {canSendPortalLink ? (
              <SendPortalLinkButton householdId={household.id} />
            ) : null}
            {canCreate ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/students/new?householdId=${household.id}`}>
                  <UserPlus aria-hidden="true" className="size-4" />
                  {translate("addChild")}
                </Link>
              </Button>
            ) : null}
            <Button asChild size="sm" variant="ghost">
              <Link
                href={`/students/households?q=${encodeURIComponent(household.name)}`}
              >
                <Users aria-hidden="true" className="size-4" />
                {translate("viewHouseholds")}
              </Link>
            </Button>
          </div>
        </div>
        <div className="mt-auto flex items-center justify-end border-t pt-4">
          <Button type="button" onClick={closeSheet}>
            <Check aria-hidden="true" className="size-4" />
            {translate("done")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ActionForm
      action={formAction}
      className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
    >
      <input type="hidden" name="householdId" value={household.id} />
      <FormField
        label={translate("name")}
        htmlFor="edit-household-name"
        error={fieldErrors?.name}
      >
        <Input
          id="edit-household-name"
          name="name"
          dir="auto"
          required
          maxLength={80}
          defaultValue={household.name}
        />
      </FormField>
      <FormField
        label={translate("contactName")}
        htmlFor="edit-household-contact-name"
      >
        <Input
          id="edit-household-contact-name"
          name="contactName"
          dir="auto"
          maxLength={80}
          defaultValue={household.contactName ?? ""}
        />
      </FormField>
      <FormField
        label={translate("contactEmail")}
        htmlFor="edit-household-contact-email"
        error={fieldErrors?.contactEmail}
      >
        <Input
          id="edit-household-contact-email"
          name="contactEmail"
          type="email"
          dir="auto"
          maxLength={120}
          defaultValue={household.contactEmail ?? ""}
        />
      </FormField>
      <FormField
        label={translate("contactPhone")}
        htmlFor="edit-household-contact-phone"
      >
        <Input
          id="edit-household-contact-phone"
          name="contactPhone"
          type="tel"
          dir="auto"
          maxLength={40}
          defaultValue={household.contactPhone ?? ""}
        />
      </FormField>
      <FormField label={translate("notes")} htmlFor="edit-household-notes">
        <Textarea
          id="edit-household-notes"
          name="notes"
          dir="auto"
          rows={3}
          maxLength={2000}
          defaultValue={household.notes ?? ""}
          placeholder={translate("notesPlaceholder")}
        />
      </FormField>

      <HouseholdMembersField
        selectedIds={selectedStudentIds}
        onChange={setSelectedStudentIds}
        students={students}
        error={fieldErrors?.studentIds}
        fieldPrefix={`edit-household-${household.id}`}
      />
      <HouseholdInheritanceCallout />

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
          {translate("cancel")}
        </Button>
        <SubmitButton
          pending={isPending}
          type="submit"
          disabled={isPending}
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("saving") : translate("save")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function EditHouseholdSheet({
  household,
  students = [],
  canCreate = false,
  canSendPortalLink = false,
}: {
  household: Omit<HouseholdView, "studentIds"> & { studentIds?: string[] };
  students?: HouseholdStudentOptionView[];
  canCreate?: boolean;
  canSendPortalLink?: boolean;
}) {
  const translate = useTranslations("Students.households");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();
  const normalizedHousehold: HouseholdView = {
    ...household,
    studentIds: household.studentIds ?? [],
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        <Pencil aria-hidden="true" className="size-4" />
        {translate("editButton")}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{translate("editTitle")}</SheetTitle>
            <SheetDescription>{translate("editDescription")}</SheetDescription>
          </SheetHeader>
          <EditHouseholdForm
            key={`${open ? "open" : "closed"}:${household.id}`}
            household={normalizedHousehold}
            students={students}
            canCreate={canCreate}
            canSendPortalLink={canSendPortalLink}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
