"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";

import { saveOrganizationSettings, type SettingsActionState } from "./actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { COUNTRIES, countryName } from "@/lib/countries";
import { LOCALE_LABELS, LOCALES, type Locale } from "@/lib/i18n/config";

type OrganizationFormProps = {
  name: string;
  supportEmail: string;
  defaultCountry: string;
  defaultLocale: Locale;
};

const initialState: SettingsActionState = undefined;

export function OrganizationForm(props: OrganizationFormProps) {
  const fingerprint = JSON.stringify([
    props.name,
    props.supportEmail,
    props.defaultCountry,
    props.defaultLocale,
  ]);
  return <OrganizationFormInner key={fingerprint} {...props} />;
}

function OrganizationFormInner({
  name,
  supportEmail,
  defaultCountry,
  defaultLocale,
}: OrganizationFormProps) {
  const translate = useTranslations("Admin.general");
  const activeLocale = useLocale();
  const [state, formAction, isPending] = useActionState(
    saveOrganizationSettings,
    initialState,
  );
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="grid gap-4 sm:grid-cols-2">
      <FormField label={translate("name")} htmlFor="org-name">
        <Input
          id="org-name"
          name="name"
          dir="auto"
          defaultValue={name}
          required
        />
      </FormField>
      <FormField label={translate("supportEmail")} htmlFor="org-support-email">
        <Input
          id="org-support-email"
          name="supportEmail"
          type="email"
          defaultValue={supportEmail}
        />
      </FormField>
      <FormField
        label={translate("defaultLanguage")}
        htmlFor="org-default-locale"
        helpText={translate("languageHint")}
      >
        <select
          id="org-default-locale"
          name="defaultLocale"
          defaultValue={defaultLocale}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
        >
          {LOCALES.map((localeOption) => (
            <option key={localeOption} value={localeOption}>
              {LOCALE_LABELS[localeOption]}
            </option>
          ))}
        </select>
      </FormField>
      <FormField
        label={translate("defaultCountry")}
        htmlFor="org-default-country"
        helpText={translate("countryHint")}
      >
        <select
          id="org-default-country"
          name="defaultCountry"
          defaultValue={defaultCountry}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
        >
          <option value="">{translate("none")}</option>
          {COUNTRIES.map((code) => (
            <option key={code} value={code}>
              {countryName(code, activeLocale)}
            </option>
          ))}
        </select>
      </FormField>
      {state && !state.ok ? (
        <p className="text-destructive-text text-sm sm:col-span-2" role="alert">
          {state.message}
        </p>
      ) : null}
      {state && state.ok ? (
        <p className="text-success-text text-sm sm:col-span-2" role="status">
          {state.message}
        </p>
      ) : null}
      <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4 sm:col-span-2">
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          size="sm"
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("saving") : translate("save")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
