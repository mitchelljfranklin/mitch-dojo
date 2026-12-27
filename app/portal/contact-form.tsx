"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { RotateCcw, Save } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { type PortalContact } from "@/lib/db/portal";

import {
  type PortalContactState,
  updatePortalContactAction,
  updatePortalPreferencesAction,
} from "./contact-actions";

export function PortalContactForm({
  contact,
  countryLabel,
}: {
  contact: PortalContact;
  countryLabel: string | null;
}) {
  const fingerprint = JSON.stringify([contact, countryLabel]);
  return (
    <PortalContactFormInner
      key={fingerprint}
      contact={contact}
      countryLabel={countryLabel}
    />
  );
}

function PortalContactFormInner({
  contact,
  countryLabel,
}: {
  contact: PortalContact;
  countryLabel: string | null;
}) {
  const translate = useTranslations("Portal.contact");
  const [state, formAction, isPending] = useActionState<
    PortalContactState,
    FormData
  >(updatePortalContactAction, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="grid gap-4">
      <input type="hidden" name="studentId" value={contact.studentId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("email")} htmlFor="email">
          <Input
            id="email"
            name="email"
            type="email"
            dir="auto"
            defaultValue={contact.email ?? ""}
          />
        </FormField>
        <FormField label={translate("phone")} htmlFor="phone">
          <Input
            id="phone"
            name="phone"
            dir="auto"
            defaultValue={contact.phone ?? ""}
          />
        </FormField>
      </div>
      <FormField label={translate("address")} htmlFor="addressLine">
        <Input
          id="addressLine"
          name="addressLine"
          dir="auto"
          defaultValue={contact.addressLine ?? ""}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label={translate("city")} htmlFor="city">
          <Input
            id="city"
            name="city"
            dir="auto"
            defaultValue={contact.city ?? ""}
          />
        </FormField>
        <FormField label={translate("state")} htmlFor="state">
          <Input
            id="state"
            name="state"
            dir="auto"
            defaultValue={contact.state ?? ""}
          />
        </FormField>
        <FormField label={translate("postcode")} htmlFor="postcode">
          <Input
            id="postcode"
            name="postcode"
            dir="auto"
            defaultValue={contact.postcode ?? ""}
          />
        </FormField>
      </div>
      <FormField
        label={translate("country")}
        htmlFor="country"
        helpText={
          contact.country
            ? translate("countryHelpStored", {
                code: contact.country,
                name: countryLabel ?? contact.country,
              })
            : translate("countryHelpEmpty")
        }
      >
        <Input
          id="country"
          name="country"
          maxLength={2}
          autoCapitalize="characters"
          defaultValue={contact.country ?? ""}
          placeholder={translate("countryPlaceholder")}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label={translate("emergencyName")}
          htmlFor="emergencyContactName"
        >
          <Input
            id="emergencyContactName"
            name="emergencyContactName"
            dir="auto"
            defaultValue={contact.emergencyContactName ?? ""}
          />
        </FormField>
        <FormField
          label={translate("emergencyPhone")}
          htmlFor="emergencyContactPhone"
        >
          <Input
            id="emergencyContactPhone"
            name="emergencyContactPhone"
            dir="auto"
            defaultValue={contact.emergencyContactPhone ?? ""}
          />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("guardianName")} htmlFor="guardianName">
          <Input
            id="guardianName"
            name="guardianName"
            dir="auto"
            defaultValue={contact.guardianName ?? ""}
          />
        </FormField>
        <FormField
          label={translate("guardianRelationship")}
          htmlFor="guardianRelationship"
        >
          <Input
            id="guardianRelationship"
            name="guardianRelationship"
            dir="auto"
            defaultValue={contact.guardianRelationship ?? ""}
          />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("guardianEmail")} htmlFor="guardianEmail">
          <Input
            id="guardianEmail"
            name="guardianEmail"
            type="email"
            dir="auto"
            defaultValue={contact.guardianEmail ?? ""}
          />
        </FormField>
        <FormField label={translate("guardianPhone")} htmlFor="guardianPhone">
          <Input
            id="guardianPhone"
            name="guardianPhone"
            dir="auto"
            defaultValue={contact.guardianPhone ?? ""}
          />
        </FormField>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton
          type="submit"
          pending={isPending}
          icon={<Save className="size-4" aria-hidden="true" />}
        >
          {isPending ? translate("saving") : translate("save")}
        </SubmitButton>
        <Button
          type="reset"
          variant="outline"
          disabled={isPending}
          className="gap-2"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          {translate("reset")}
        </Button>
      </div>
    </ActionForm>
  );
}

export function PortalPreferencesForm({
  studentId,
  emailOptOut,
}: {
  studentId: string;
  emailOptOut: boolean;
}) {
  const fingerprint = JSON.stringify([studentId, emailOptOut]);
  return (
    <PortalPreferencesFormInner
      key={fingerprint}
      studentId={studentId}
      emailOptOut={emailOptOut}
    />
  );
}

function PortalPreferencesFormInner({
  studentId,
  emailOptOut,
}: {
  studentId: string;
  emailOptOut: boolean;
}) {
  const translate = useTranslations("Portal.preferences");
  const [state, formAction, isPending] = useActionState<
    PortalContactState,
    FormData
  >(updatePortalPreferencesAction, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="grid gap-3">
      <input type="hidden" name="studentId" value={studentId} />
      <label className="flex w-fit items-start gap-2 text-sm">
        <Checkbox
          name="emailOptOut"
          defaultChecked={emailOptOut}
          className="mt-0.5"
        />
        <span>{translate("pause")}</span>
      </label>
      <p className="text-muted-foreground text-xs">{translate("note")}</p>
      <div>
        <SubmitButton
          type="submit"
          variant="outline"
          pending={isPending}
          icon={<Save className="size-4" aria-hidden="true" />}
        >
          {isPending ? translate("saving") : translate("save")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
