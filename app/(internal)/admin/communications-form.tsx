"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import { SubmitButton } from "@/components/ui/submit-button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { saveCommunicationsSettings } from "./actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";

type CommunicationsFormProps = {
  classRemindersEnabled: boolean;
  classReminderHoursBefore: number;
  paymentRemindersEnabled: boolean;
  paymentReminderDaysBeforeDue: number;
  paymentReminderOverdueDays: number;
  birthdayEmailsEnabled: boolean;
  trialFollowUpsEnabled: boolean;
  trialFollowUpDaysAfterJoin: number;
  bookingConfirmationsEnabled: boolean;
  bookingStaffAlertsEnabled: boolean;
  bookingStaffAlertRecipients: string[];
  agreementRemindersEnabled: boolean;
  verificationRemindersEnabled: boolean;
  verificationReminderDaysBefore: number;
  verificationReminderRecipients: string[];
};

type SettingsActionState = { ok: boolean; message: string } | undefined;

export function CommunicationsForm(props: CommunicationsFormProps) {
  const fingerprint = JSON.stringify(props);
  return <CommunicationsFormInner key={fingerprint} {...props} />;
}

function CommunicationsFormInner({
  classRemindersEnabled,
  classReminderHoursBefore,
  paymentRemindersEnabled,
  paymentReminderDaysBeforeDue,
  paymentReminderOverdueDays,
  birthdayEmailsEnabled,
  trialFollowUpsEnabled,
  trialFollowUpDaysAfterJoin,
  bookingConfirmationsEnabled,
  bookingStaffAlertsEnabled,
  bookingStaffAlertRecipients,
  agreementRemindersEnabled,
  verificationRemindersEnabled,
  verificationReminderDaysBefore,
  verificationReminderRecipients,
}: CommunicationsFormProps) {
  const translate = useTranslations("Admin.communications.form");
  const [state, formAction, isPending] = useActionState<
    SettingsActionState,
    FormData
  >(saveCommunicationsSettings, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="grid gap-6 md:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold">{translate("classTitle")}</h3>
          <p className="text-muted-foreground text-xs">
            {translate("classHint")}
          </p>
        </div>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="classRemindersEnabled"
            defaultChecked={classRemindersEnabled}
          />
          {translate("classEnable")}
        </label>
        <div className="max-w-xs">
          <FormField
            label={translate("classHours")}
            htmlFor="classReminderHoursBefore"
          >
            <Input
              id="classReminderHoursBefore"
              name="classReminderHoursBefore"
              type="number"
              min={1}
              max={48}
              defaultValue={classReminderHoursBefore}
            />
          </FormField>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold">{translate("paymentTitle")}</h3>
          <p className="text-muted-foreground text-xs">
            {translate("paymentHint")}
          </p>
        </div>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="paymentRemindersEnabled"
            defaultChecked={paymentRemindersEnabled}
          />
          {translate("paymentEnable")}
        </label>
        <div className="grid max-w-xs gap-3">
          <FormField
            label={translate("paymentDays")}
            htmlFor="paymentReminderDaysBeforeDue"
          >
            <Input
              id="paymentReminderDaysBeforeDue"
              name="paymentReminderDaysBeforeDue"
              type="number"
              min={0}
              max={30}
              defaultValue={paymentReminderDaysBeforeDue}
            />
          </FormField>
          <FormField
            label={translate("paymentOverdue")}
            htmlFor="paymentReminderOverdueDays"
          >
            <Input
              id="paymentReminderOverdueDays"
              name="paymentReminderOverdueDays"
              type="number"
              min={1}
              max={90}
              defaultValue={paymentReminderOverdueDays}
            />
          </FormField>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <h3 className="text-sm font-semibold">{translate("birthdayTitle")}</h3>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="birthdayEmailsEnabled"
            defaultChecked={birthdayEmailsEnabled}
          />
          {translate("birthdayEnable")}
        </label>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold">{translate("trialTitle")}</h3>
          <p className="text-muted-foreground text-xs">
            {translate("trialHint")}
          </p>
        </div>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="trialFollowUpsEnabled"
            defaultChecked={trialFollowUpsEnabled}
          />
          {translate("trialEnable")}
        </label>
        <div className="max-w-xs">
          <FormField
            label={translate("trialDays")}
            htmlFor="trialFollowUpDaysAfterJoin"
          >
            <Input
              id="trialFollowUpDaysAfterJoin"
              name="trialFollowUpDaysAfterJoin"
              type="number"
              min={1}
              max={60}
              defaultValue={trialFollowUpDaysAfterJoin}
            />
          </FormField>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold">{translate("bookingTitle")}</h3>
          <p className="text-muted-foreground text-xs">
            {translate("bookingHint")}
          </p>
        </div>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="bookingConfirmationsEnabled"
            defaultChecked={bookingConfirmationsEnabled}
          />
          {translate("bookingEnable")}
        </label>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold">{translate("staffTitle")}</h3>
          <p className="text-muted-foreground text-xs">
            {translate("staffHint")}
          </p>
        </div>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="bookingStaffAlertsEnabled"
            defaultChecked={bookingStaffAlertsEnabled}
          />
          {translate("staffEnable")}
        </label>
        <div className="max-w-md">
          <FormField
            label={translate("staffRecipients")}
            htmlFor="bookingStaffAlertRecipients"
            helpText={translate("staffRecipientsHint")}
          >
            <Input
              id="bookingStaffAlertRecipients"
              name="bookingStaffAlertRecipients"
              type="text"
              placeholder={translate("staffRecipientsPlaceholder")}
              defaultValue={bookingStaffAlertRecipients.join(", ")}
            />
          </FormField>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold">
            {translate("agreementTitle")}
          </h3>
          <p className="text-muted-foreground text-xs">
            {translate("agreementHint")}
          </p>
        </div>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="agreementRemindersEnabled"
            defaultChecked={agreementRemindersEnabled}
          />
          {translate("agreementEnable")}
        </label>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold">
            {translate("verificationTitle")}
          </h3>
          <p className="text-muted-foreground text-xs">
            {translate("verificationHint")}
          </p>
        </div>
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name="verificationRemindersEnabled"
            defaultChecked={verificationRemindersEnabled}
          />
          {translate("verificationEnable")}
        </label>
        <div className="max-w-xs">
          <FormField
            label={translate("verificationDays")}
            htmlFor="verificationReminderDaysBefore"
          >
            <Input
              id="verificationReminderDaysBefore"
              name="verificationReminderDaysBefore"
              type="number"
              min={1}
              max={365}
              defaultValue={verificationReminderDaysBefore}
            />
          </FormField>
        </div>
        <div className="max-w-md">
          <FormField
            label={translate("verificationRecipients")}
            htmlFor="verificationReminderRecipients"
            helpText={translate("verificationRecipientsHint")}
          >
            <Input
              id="verificationReminderRecipients"
              name="verificationReminderRecipients"
              type="text"
              placeholder={translate("verificationRecipientsPlaceholder")}
              defaultValue={verificationReminderRecipients.join(", ")}
            />
          </FormField>
        </div>
      </div>

      {state && !state.ok ? (
        <p className="text-destructive-text text-sm md:col-span-2" role="alert">
          {state.message}
        </p>
      ) : null}
      {state && state.ok ? (
        <p className="text-success-text text-sm md:col-span-2" role="status">
          {state.message}
        </p>
      ) : null}
      <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4 md:col-span-2">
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
