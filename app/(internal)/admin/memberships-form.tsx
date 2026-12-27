"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import { SubmitButton } from "@/components/ui/submit-button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { saveMembershipsSettings } from "./actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";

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

export function MembershipsForm(props: MembershipsFormProps) {
  const fingerprint = JSON.stringify(props);
  return <MembershipsFormInner key={fingerprint} {...props} />;
}

function MembershipsFormInner({
  currency,
  invoiceDueDays,
  suspendAfterOverdueDays,
  autoGenerateInvoices,
  taxRatePercent,
  taxLabel,
  blockCheckinOnOutstandingAgreements,
}: MembershipsFormProps) {
  const translate = useTranslations("Admin.memberships.form");
  const [state, formAction, isPending] = useActionState<
    SettingsActionState,
    FormData
  >(saveMembershipsSettings, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="grid gap-6 sm:grid-cols-2">
      <FormField
        label={translate("currency")}
        htmlFor="currency"
        helpText={translate("currencyHint")}
      >
        <Input
          id="currency"
          name="currency"
          defaultValue={currency}
          maxLength={3}
          placeholder={translate("currencyPlaceholder")}
          className="w-32"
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
          defaultValue={invoiceDueDays}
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
          defaultValue={suspendAfterOverdueDays}
          className="w-32"
        />
      </FormField>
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
          defaultValue={taxRatePercent}
          className="w-32"
        />
      </FormField>
      <FormField label={translate("taxLabel")} htmlFor="taxLabel">
        <Input
          id="taxLabel"
          name="taxLabel"
          maxLength={20}
          defaultValue={taxLabel}
          placeholder={translate("taxLabelPlaceholder")}
          className="w-44"
        />
      </FormField>

      <div className="flex min-w-0 flex-col gap-3 sm:col-span-2">
        <div>
          <h3 className="text-sm font-semibold">
            {translate("generationTitle")}
          </h3>
          <p className="text-muted-foreground text-xs">
            {translate("generationHint")}
          </p>
        </div>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="autoGenerateInvoices"
            defaultChecked={autoGenerateInvoices}
          />
          {translate("autoGenerate")}
        </label>
      </div>
      <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="blockCheckinOnOutstandingAgreements"
            defaultChecked={blockCheckinOnOutstandingAgreements}
          />
          {translate("blockCheckin")}
        </label>
        <p className="text-muted-foreground text-xs">
          {translate("blockCheckinHint")}
        </p>
      </div>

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
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("saving") : translate("save")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
