"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState, useState } from "react";
import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  Building2,
  ChevronRight,
  GraduationCap,
  MapPin,
  Palette,
  RotateCcw,
  Save,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { SectionCard } from "@/components/section-card";
import { SettingsSection } from "@/components/settings-section";
import { Textarea } from "@/components/ui/textarea";

import { saveOrganizationSettings, type SettingsActionState } from "./actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { COUNTRIES, countryName } from "@/lib/countries";
import { LOCALE_LABELS, LOCALES, type Locale } from "@/lib/i18n/config";
import {
  isOrganizationFormDirty,
  type OrganizationFormValues,
} from "@/lib/admin-general";

type OrganizationFormProps = {
  name: string;
  supportEmail: string;
  defaultCountry: string;
  defaultLocale: Locale;
  bookingHeadline: string;
  bookingDescription: string;
  learningEnabled: boolean;
  canManageAppearance: boolean;
  canManageLocations: boolean;
};

const initialState: SettingsActionState = undefined;

export function OrganizationForm(props: OrganizationFormProps) {
  const fingerprint = JSON.stringify([
    props.name,
    props.supportEmail,
    props.defaultCountry,
    props.defaultLocale,
    props.bookingHeadline,
    props.bookingDescription,
    props.learningEnabled,
    props.canManageAppearance,
    props.canManageLocations,
  ]);
  return <OrganizationFormInner key={fingerprint} {...props} />;
}

function OrganizationFormInner({
  name,
  supportEmail,
  defaultCountry,
  defaultLocale,
  bookingHeadline,
  bookingDescription,
  learningEnabled,
  canManageAppearance,
  canManageLocations,
}: OrganizationFormProps) {
  const translate = useTranslations("Admin.general");
  const activeLocale = useLocale();
  const saved: OrganizationFormValues = {
    name,
    supportEmail,
    defaultCountry,
    defaultLocale,
    bookingHeadline,
    bookingDescription,
    learningEnabled,
  };
  const [values, setValues] = useState<OrganizationFormValues>(saved);
  const [state, formAction, isPending] = useActionState(
    saveOrganizationSettings,
    initialState,
  );
  useActionFeedback(state);
  const dirty = isOrganizationFormDirty(saved, values);

  function setField<K extends keyof OrganizationFormValues>(
    field: K,
    value: OrganizationFormValues[K],
  ) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  return (
    <ActionForm
      action={formAction}
      className="grid gap-4 lg:grid-cols-3 lg:items-start"
    >
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
        <SettingsSection
          icon={Building2}
          title={translate("cardTitle")}
          description={translate("cardDescription")}
          actions={
            dirty ? (
              <Badge
                variant="secondary"
                className="bg-warning/10 text-warning-text border-transparent text-xs"
              >
                {translate("unsaved")}
              </Badge>
            ) : null
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={translate("name")}
              htmlFor="org-name"
              helpText={translate("nameHint")}
            >
              <Input
                id="org-name"
                name="name"
                dir="auto"
                value={values.name}
                onChange={(event) => setField("name", event.target.value)}
                placeholder={translate("namePlaceholder")}
                required
              />
            </FormField>
            <FormField
              label={translate("supportEmail")}
              htmlFor="org-support-email"
              helpText={translate("supportEmailHint")}
            >
              <Input
                id="org-support-email"
                name="supportEmail"
                type="email"
                value={values.supportEmail}
                onChange={(event) =>
                  setField("supportEmail", event.target.value)
                }
                placeholder={translate("supportEmailPlaceholder")}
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
                value={values.defaultLocale}
                onChange={(event) =>
                  setField("defaultLocale", event.target.value)
                }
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
                value={values.defaultCountry}
                onChange={(event) =>
                  setField("defaultCountry", event.target.value)
                }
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
              <p
                className="text-destructive-text text-sm sm:col-span-2"
                role="alert"
              >
                {state.message}
              </p>
            ) : null}
          </div>
        </SettingsSection>

        <SettingsSection
          icon={Palette}
          title={translate("booking.title")}
          description={translate("booking.description")}
        >
          <div className="grid gap-4">
            <FormField
              label={translate("booking.headline")}
              htmlFor="general-booking-headline"
              helpText={translate("booking.headlineHint")}
            >
              <Input
                id="general-booking-headline"
                name="bookingHeadline"
                dir="auto"
                maxLength={120}
                value={values.bookingHeadline}
                onChange={(event) =>
                  setField("bookingHeadline", event.target.value)
                }
              />
            </FormField>
            <FormField
              label={translate("booking.supportingCopy")}
              htmlFor="general-booking-description"
              helpText={translate("booking.supportingCopyHint")}
            >
              <Textarea
                id="general-booking-description"
                name="bookingDescription"
                dir="auto"
                rows={3}
                maxLength={300}
                value={values.bookingDescription}
                onChange={(event) =>
                  setField("bookingDescription", event.target.value)
                }
              />
            </FormField>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={GraduationCap}
          title={translate("learning.title")}
          description={translate("learning.description")}
        >
          <input type="hidden" name="learningEnabledPresent" value="1" />
          <div className="flex items-start gap-3">
            <Checkbox
              id="org-learning-enabled"
              name="learningEnabled"
              checked={values.learningEnabled}
              onCheckedChange={(checked) =>
                setField("learningEnabled", checked === true)
              }
            />
            <div className="grid gap-1">
              <Label htmlFor="org-learning-enabled">
                {translate("learning.enable")}
              </Label>
              <p className="text-muted-foreground text-xs">
                {translate("learning.hint")}
              </p>
            </div>
          </div>
        </SettingsSection>
      </div>

      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[calc(var(--app-header-height)+1rem)]">
        <SectionCard title={translate("preview.title")}>
          <div className="bg-muted/20 rounded-xl border p-4">
            <p
              className="text-muted-foreground text-xs font-medium tracking-wide uppercase"
              dir="auto"
            >
              {values.name.trim() || translate("namePlaceholder")}
            </p>
            <h3
              className="mt-2 text-lg font-semibold tracking-tight"
              dir="auto"
            >
              {values.bookingHeadline.trim() ||
                translate("booking.defaultHeadline")}
            </h3>
            <p
              className="text-muted-foreground mt-1 text-sm break-words"
              dir="auto"
            >
              {values.bookingDescription}
            </p>
            <span className="bg-primary text-primary-foreground mt-4 inline-flex h-9 items-center rounded-md px-3 text-sm font-medium">
              {translate("preview.cta")}
            </span>
          </div>
          <p className="text-muted-foreground mt-3 text-xs">
            {translate("preview.note")}
          </p>
        </SectionCard>

        {canManageAppearance || canManageLocations ? (
          <SectionCard title={translate("quickLinks.title")}>
            <ul className="divide-border/60 divide-y">
              {canManageAppearance ? (
                <li>
                  <NextLink
                    href="/admin/appearance"
                    className="focus-visible:ring-ring/50 flex items-start justify-between gap-2 rounded-md py-2 outline-none focus-visible:ring-2"
                  >
                    <span className="flex min-w-0 items-start gap-2">
                      <Palette
                        aria-hidden="true"
                        className="text-muted-foreground mt-0.5 size-4 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">
                          {translate("quickLinks.appearance")}
                        </span>
                        <span className="text-muted-foreground block text-xs">
                          {translate("quickLinks.appearanceHint")}
                        </span>
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="text-muted-foreground mt-0.5 size-4 shrink-0 rtl:rotate-180"
                    />
                  </NextLink>
                </li>
              ) : null}
              {canManageLocations ? (
                <li>
                  <NextLink
                    href="/admin/locations"
                    className="focus-visible:ring-ring/50 flex items-start justify-between gap-2 rounded-md py-2 outline-none focus-visible:ring-2"
                  >
                    <span className="flex min-w-0 items-start gap-2">
                      <MapPin
                        aria-hidden="true"
                        className="text-muted-foreground mt-0.5 size-4 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">
                          {translate("quickLinks.locations")}
                        </span>
                        <span className="text-muted-foreground block text-xs">
                          {translate("quickLinks.locationsHint")}
                        </span>
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="text-muted-foreground mt-0.5 size-4 shrink-0 rtl:rotate-180"
                    />
                  </NextLink>
                </li>
              ) : null}
            </ul>
          </SectionCard>
        ) : null}
      </aside>

      <div className="border-border/60 bg-card/95 sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 shadow-sm backdrop-blur lg:col-span-3">
        <span className="text-sm font-medium" aria-live="polite" role="status">
          {dirty ? translate("dirtyHint") : translate("cleanHint")}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!dirty || isPending}
            onClick={() => setValues(saved)}
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {translate("reset")}
          </Button>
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
      </div>
    </ActionForm>
  );
}
