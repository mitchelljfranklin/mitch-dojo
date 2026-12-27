"use client";

import { useActionState, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  BadgePercent,
  CalendarClock,
  CheckCircle2,
  RotateCcw,
  Save,
  ShieldAlert,
} from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { InfoCallout } from "@/components/info-callout";
import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  clampInvoiceDueDays,
  computeSampleInvoicePreview,
  formatMoney,
  getMembershipConsequences,
} from "@/lib/settings/membership-preview";

import { saveMembershipsSettings } from "./actions";

type MembershipsFormProps = {
  currency: string;
  invoiceDueDays: number;
  suspendAfterOverdueDays: number;
  autoGenerateInvoices: boolean;
  taxRatePercent: number;
  taxLabel: string;
  blockCheckinOnOutstandingAgreements: boolean;
};

type SettingsActionState = { ok: boolean; message: string } | undefined;

type FormValues = {
  currency: string;
  invoiceDueDays: string;
  suspendAfterOverdueDays: string;
  autoGenerateInvoices: boolean;
  taxRatePercent: string;
  taxLabel: string;
  blockCheckinOnOutstandingAgreements: boolean;
};

function toFormValues(props: MembershipsFormProps): FormValues {
  return {
    currency: props.currency,
    invoiceDueDays: String(props.invoiceDueDays),
    suspendAfterOverdueDays: String(props.suspendAfterOverdueDays),
    autoGenerateInvoices: props.autoGenerateInvoices,
    taxRatePercent: String(props.taxRatePercent),
    taxLabel: props.taxLabel,
    blockCheckinOnOutstandingAgreements:
      props.blockCheckinOnOutstandingAgreements,
  };
}

export function MembershipsForm(props: MembershipsFormProps) {
  const fingerprint = JSON.stringify(props);
  return <MembershipsFormInner key={fingerprint} {...props} />;
}

function MembershipsFormInner(props: MembershipsFormProps) {
  const translate = useTranslations("Admin.memberships.form");
  const translatePreview = useTranslations("Admin.memberships.preview");
  const translateConsequences = useTranslations(
    "Admin.memberships.consequences",
  );
  const formatter = useFormatter();
  const locale = useLocale();
  const [state, formAction, isPending] = useActionState<
    SettingsActionState,
    FormData
  >(saveMembershipsSettings, undefined);
  useActionFeedback(state);

  const savedValues = toFormValues(props);
  const [values, setValues] = useState<FormValues>(savedValues);
  const isDirty = JSON.stringify(values) !== JSON.stringify(savedValues);

  const previewInput = {
    currency: values.currency,
    invoiceDueDays: clampInvoiceDueDays(Number(values.invoiceDueDays)),
    taxRatePercent: Number(values.taxRatePercent) || 0,
    taxLabel: values.taxLabel,
    autoGenerateInvoices: values.autoGenerateInvoices,
    suspendAfterOverdueDays: Number(values.suspendAfterOverdueDays) || 0,
  };
  const preview = computeSampleInvoicePreview(previewInput);
  const consequences = getMembershipConsequences(previewInput, {
    autoGenerateInvoices: props.autoGenerateInvoices,
    suspendAfterOverdueDays: props.suspendAfterOverdueDays,
  });
  return (
    <ActionForm action={formAction} className="flex flex-col gap-6">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <SectionCard
            title={translate("billingTitle")}
            description={translate("billingDescription")}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={translate("currency")}
                htmlFor="currency"
                helpText={translate("currencyHint")}
              >
                <Input
                  id="currency"
                  name="currency"
                  value={values.currency}
                  onChange={(event) =>
                    setValues({ ...values, currency: event.target.value })
                  }
                  maxLength={3}
                  placeholder={translate("currencyPlaceholder")}
                  className="w-32 uppercase"
                />
              </FormField>
              <FormField
                label={translate("invoiceDueDays")}
                htmlFor="invoiceDueDays"
                helpText={translate("invoiceDueDaysHint")}
              >
                <Input
                  id="invoiceDueDays"
                  name="invoiceDueDays"
                  type="number"
                  min={0}
                  max={90}
                  value={values.invoiceDueDays}
                  onChange={(event) =>
                    setValues({
                      ...values,
                      invoiceDueDays: event.target.value,
                    })
                  }
                  className="w-32"
                />
              </FormField>
              <FormField
                label={translate("suspendAfter")}
                htmlFor="suspendAfterOverdueDays"
                helpText={translate("suspendAfterHint")}
              >
                <Input
                  id="suspendAfterOverdueDays"
                  name="suspendAfterOverdueDays"
                  type="number"
                  min={0}
                  max={365}
                  value={values.suspendAfterOverdueDays}
                  onChange={(event) =>
                    setValues({
                      ...values,
                      suspendAfterOverdueDays: event.target.value,
                    })
                  }
                  className="w-32"
                />
              </FormField>
              <div className="flex min-w-0 flex-col gap-2">
                <span className="text-sm leading-none font-medium">
                  {translate("generationTitle")}
                </span>
                <label className="flex w-fit items-center gap-2 text-sm">
                  <Checkbox
                    name="autoGenerateInvoices"
                    checked={values.autoGenerateInvoices}
                    onCheckedChange={(checked) =>
                      setValues({
                        ...values,
                        autoGenerateInvoices: checked === true,
                      })
                    }
                  />
                  {translate("autoGenerate")}
                </label>
                <p className="text-muted-foreground text-xs">
                  {translate("generationHint")}
                </p>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title={translate("taxTitle")}
            description={translate("taxDescription")}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={translate("taxRate")}
                htmlFor="taxRatePercent"
                helpText={translate("taxHint")}
              >
                <Input
                  id="taxRatePercent"
                  name="taxRatePercent"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={values.taxRatePercent}
                  onChange={(event) =>
                    setValues({
                      ...values,
                      taxRatePercent: event.target.value,
                    })
                  }
                  className="w-32"
                />
              </FormField>
              <FormField
                label={translate("taxLabel")}
                htmlFor="taxLabel"
                helpText={translate("taxLabelHint")}
              >
                <Input
                  id="taxLabel"
                  name="taxLabel"
                  maxLength={20}
                  value={values.taxLabel}
                  onChange={(event) =>
                    setValues({ ...values, taxLabel: event.target.value })
                  }
                  placeholder={translate("taxLabelPlaceholder")}
                  className="w-44"
                />
              </FormField>
            </div>
          </SectionCard>

          <SectionCard
            title={translate("gateTitle")}
            description={translate("gateDescription")}
          >
            <label className="flex items-start gap-3 text-sm">
              <Checkbox
                name="blockCheckinOnOutstandingAgreements"
                checked={values.blockCheckinOnOutstandingAgreements}
                onCheckedChange={(checked) =>
                  setValues({
                    ...values,
                    blockCheckinOnOutstandingAgreements: checked === true,
                  })
                }
                className="mt-0.5"
              />
              <span className="flex flex-col gap-1">
                <span className="font-semibold">
                  {translate("blockCheckin")}
                </span>
                <span className="text-muted-foreground text-xs">
                  {translate("blockCheckinHint")}
                </span>
              </span>
            </label>
          </SectionCard>

          {state && !state.ok ? (
            <p className="text-destructive-text text-sm" role="alert">
              {state.message}
            </p>
          ) : null}
          {state && state.ok ? (
            <p className="text-success-text text-sm" role="status">
              {state.message}
            </p>
          ) : null}
          <div className="border-border/60 flex flex-wrap items-center justify-end gap-2 border-t pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setValues(savedValues)}
              disabled={!isDirty || isPending}
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              {translate("reset")}
            </Button>
            <SubmitButton
              type="submit"
              pending={isPending}
              disabled={isPending}
              icon={<Save aria-hidden="true" className="size-4" />}
            >
              {isPending ? translate("saving") : translate("save")}
            </SubmitButton>
          </div>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <SectionCard
            title={translatePreview("title")}
            description={translatePreview("description")}
          >
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm">
                  {translatePreview("invoiceNumber")}
                </strong>
                <Badge className="bg-info/10 text-info-text">
                  {translatePreview("status")}
                </Badge>
              </div>
              <dl className="grid gap-2 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translatePreview("issued")}
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {formatter.dateTime(preview.issuedOn, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translatePreview("due")}
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {formatter.dateTime(preview.dueOn, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translatePreview("itemLabel")}
                  </dt>
                  <dd className="text-end font-medium">
                    {translatePreview("itemName")} ·{" "}
                    {formatMoney(
                      preview.subtotalCents,
                      preview.currency,
                      locale,
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {preview.taxLabel || translatePreview("tax")}
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {formatMoney(preview.taxCents, preview.currency, locale)}
                  </dd>
                </div>
              </dl>
              <div className="border-border/60 flex items-center justify-between gap-2 border-t pt-3 text-base font-semibold">
                <span>{translatePreview("total")}</span>
                <span className="tabular-nums">
                  {formatMoney(preview.totalCents, preview.currency, locale)}
                </span>
              </div>
              <div className="text-muted-foreground flex flex-col gap-1 text-xs">
                <p>
                  {translatePreview("dueNote", {
                    days: previewInput.invoiceDueDays,
                  })}
                </p>
                <p>
                  {previewInput.autoGenerateInvoices
                    ? translatePreview("autoOn")
                    : translatePreview("autoOff")}
                </p>
                <p>
                  {previewInput.suspendAfterOverdueDays === 0
                    ? translatePreview("suspensionOff")
                    : translatePreview("suspensionOn", {
                        days: previewInput.suspendAfterOverdueDays,
                      })}
                </p>
              </div>
            </div>
          </SectionCard>

          <SectionCard title={translatePreview("checkinTitle")}>
            <div className="flex flex-col gap-3 text-sm">
              <div className="flex items-start gap-2">
                {values.blockCheckinOnOutstandingAgreements ? (
                  <ShieldAlert
                    aria-hidden="true"
                    className="text-warning-text mt-0.5 size-4 shrink-0"
                  />
                ) : (
                  <CheckCircle2
                    aria-hidden="true"
                    className="text-success-text mt-0.5 size-4 shrink-0"
                  />
                )}
                <p className="text-muted-foreground text-xs">
                  {values.blockCheckinOnOutstandingAgreements
                    ? translatePreview("gateOn")
                    : translatePreview("gateOff")}
                </p>
              </div>
            </div>
          </SectionCard>
        </aside>
      </div>

      {consequences.length > 0 ? (
        <div className="flex flex-col gap-3" role="status">
          {consequences.map((consequence) => {
            if (consequence.kind === "autoGenerationOff") {
              return (
                <InfoCallout
                  key={consequence.kind}
                  tone="warning"
                  title={translateConsequences("autoOffTitle")}
                  icon={<CalendarClock className="size-4" />}
                >
                  {translateConsequences("autoOffBody")}
                </InfoCallout>
              );
            }
            if (consequence.kind === "suspensionDisabled") {
              return (
                <InfoCallout
                  key={consequence.kind}
                  tone="warning"
                  title={translateConsequences("suspensionDisabledTitle")}
                  icon={<ShieldAlert className="size-4" />}
                >
                  {translateConsequences("suspensionDisabledBody", {
                    from: props.suspendAfterOverdueDays,
                  })}
                </InfoCallout>
              );
            }
            return (
              <InfoCallout
                key={consequence.kind}
                tone="warning"
                title={translateConsequences("suspensionLoweredTitle")}
                icon={<BadgePercent className="size-4" />}
              >
                {translateConsequences("suspensionLoweredBody", {
                  from: consequence.from,
                  to: consequence.to,
                })}
              </InfoCallout>
            );
          })}
        </div>
      ) : null}
    </ActionForm>
  );
}
