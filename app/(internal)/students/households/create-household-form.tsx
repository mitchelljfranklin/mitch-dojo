"use client";

import Link from "next/link";
import { useActionState, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Plus, Save, UserPlus, Users, X } from "lucide-react";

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
  createHouseholdAction,
  type HouseholdActionState,
} from "@/lib/actions/households";

import {
  HouseholdInheritanceCallout,
  HouseholdMembersField,
  type HouseholdStudentOptionView,
} from "./household-members-field";
import { SendPortalLinkButton } from "./send-portal-link-button";

function CreateHouseholdForm({
  students,
  canEditRoster,
  canCreate,
  canSendPortalLink,
  onClose,
}: {
  students: HouseholdStudentOptionView[];
  canEditRoster: boolean;
  canCreate: boolean;
  canSendPortalLink: boolean;
  onClose: () => void;
}) {
  const translate = useTranslations("Students.households");
  const [state, formAction, isPending] = useActionState<
    HouseholdActionState,
    FormData
  >(createHouseholdAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const createdHousehold =
    saved && state && "household" in state ? state.household : undefined;
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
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
          {createdHousehold ? (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {canSendPortalLink ? (
                <SendPortalLinkButton householdId={createdHousehold.id} />
              ) : null}
              {canCreate ? (
                <Button asChild size="sm" variant="outline">
                  <Link
                    href={`/students/new?householdId=${createdHousehold.id}`}
                  >
                    <UserPlus aria-hidden="true" className="size-4" />
                    {translate("addChild")}
                  </Link>
                </Button>
              ) : null}
              <Button asChild size="sm" variant="ghost">
                <Link
                  href={`/students/households?q=${encodeURIComponent(createdHousehold.name)}`}
                >
                  <Users aria-hidden="true" className="size-4" />
                  {translate("viewHouseholds")}
                </Link>
              </Button>
            </div>
          ) : null}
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
      <FormField
        label={translate("name")}
        htmlFor="household-name"
        error={fieldErrors?.name}
      >
        <Input
          id="household-name"
          name="name"
          dir="auto"
          required
          maxLength={80}
          placeholder={translate("namePlaceholder")}
        />
      </FormField>
      <FormField
        label={translate("contactName")}
        htmlFor="household-contact-name"
      >
        <Input
          id="household-contact-name"
          name="contactName"
          dir="auto"
          maxLength={80}
          placeholder={translate("contactPlaceholder")}
        />
      </FormField>
      <FormField
        label={translate("contactEmail")}
        htmlFor="household-contact-email"
        error={fieldErrors?.contactEmail}
      >
        <Input
          id="household-contact-email"
          name="contactEmail"
          type="email"
          dir="auto"
          maxLength={120}
        />
      </FormField>
      <FormField
        label={translate("contactPhone")}
        htmlFor="household-contact-phone"
      >
        <Input
          id="household-contact-phone"
          name="contactPhone"
          type="tel"
          dir="auto"
          maxLength={40}
        />
      </FormField>
      <FormField label={translate("notes")} htmlFor="household-notes">
        <Textarea
          id="household-notes"
          name="notes"
          dir="auto"
          rows={3}
          maxLength={2000}
          placeholder={translate("notesPlaceholder")}
        />
      </FormField>

      {canEditRoster ? (
        <HouseholdMembersField
          selectedIds={selectedStudentIds}
          onChange={setSelectedStudentIds}
          students={students}
          error={fieldErrors?.studentIds}
          fieldPrefix="create-household"
        />
      ) : null}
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
          {isPending ? translate("creating") : translate("create")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function CreateHouseholdSheet({
  students = [],
  canEditRoster = false,
  canCreate = false,
  canSendPortalLink = false,
}: {
  students?: HouseholdStudentOptionView[];
  canEditRoster?: boolean;
  canCreate?: boolean;
  canSendPortalLink?: boolean;
}) {
  const translate = useTranslations("Students.households");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const newParam = searchParams.get("new") === "1";

  const clearNewParam = useCallback(() => {
    if (!newParam) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete("new");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }, [newParam, pathname, router, searchParams]);

  useEffect(() => {
    if (newParam) setOpen(true);
  }, [newParam, setOpen]);

  const closeSheet = useCallback(() => {
    close();
    clearNewParam();
  }, [clearNewParam, close]);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      onOpenChange(next);
      if (!next) clearNewParam();
    },
    [clearNewParam, onOpenChange],
  );

  return (
    <>
      <Button ref={triggerRef} onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" className="size-4" />
        {translate("newButton")}
      </Button>
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{translate("newTitle")}</SheetTitle>
            <SheetDescription>{translate("newDescription")}</SheetDescription>
          </SheetHeader>
          <CreateHouseholdForm
            key={open ? "open" : "closed"}
            students={students}
            canEditRoster={canEditRoster}
            canCreate={canCreate}
            canSendPortalLink={canSendPortalLink}
            onClose={closeSheet}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
