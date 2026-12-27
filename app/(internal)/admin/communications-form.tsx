"use client";

import { useActionState, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { RecipientListField } from "@/components/recipient-list-field";
import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Link as UiLink } from "@/components/ui/link";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";

import { saveCommunicationsSettings } from "./actions";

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

function ReminderCard({
  title,
  description,
  enabled,
  toggleLabel,
  onToggle,
  toggleName,
  children,
}: {
  title: string;
  description: string;
  enabled: boolean;
  toggleLabel: string;
  onToggle: (checked: boolean) => void;
  toggleName: string;
  children?: ReactNode;
}) {
  const translate = useTranslations("Admin.communications.form");
  return (
    <SectionCard
      title={title}
      description={description}
      actions={
        <Badge
          className={
            enabled
              ? "bg-success/10 text-success-text"
              : "bg-muted text-muted-foreground"
          }
        >
          {enabled ? translate("enabled") : translate("disabled")}
        </Badge>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox
            name={toggleName}
            checked={enabled}
            onCheckedChange={(checked) => onToggle(checked === true)}
          />
          {toggleLabel}
        </label>
        {children}
      </div>
    </SectionCard>
  );
}

function TemplateLink({ template }: { template: string }) {
  const translate = useTranslations("Admin.communications.form");
  return (
    <UiLink
      href={`/admin/templates?template=${template}`}
      className="text-primary-text w-fit text-sm font-medium underline-offset-4 hover:underline"
    >
      {translate("templatesLink")}
    </UiLink>
  );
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

  const [toggles, setToggles] = useState({
    class: classRemindersEnabled,
    payment: paymentRemindersEnabled,
    birthday: birthdayEmailsEnabled,
    trial: trialFollowUpsEnabled,
    booking: bookingConfirmationsEnabled,
    staff: bookingStaffAlertsEnabled,
    agreement: agreementRemindersEnabled,
    verification: verificationRemindersEnabled,
  });
  const [staffRecipients, setStaffRecipients] = useState(
    bookingStaffAlertRecipients.join(", "),
  );
  const [verificationRecipients, setVerificationRecipients] = useState(
    verificationReminderRecipients.join(", "),
  );

  function setToggle(key: keyof typeof toggles, value: boolean) {
    setToggles((previous) => ({ ...previous, [key]: value }));
  }

  return (
    <ActionForm action={formAction} className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <ReminderCard
          title={translate("classTitle")}
          description={translate("classHint")}
          enabled={toggles.class}
          toggleLabel={translate("classEnable")}
          toggleName="classRemindersEnabled"
          onToggle={(value) => setToggle("class", value)}
        >
          <div className="max-w-xs">
            <FormField
              label={translate("classHours")}
              htmlFor="classReminderHoursBefore"
              helpText={translate("classHoursHint")}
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
          <TemplateLink template="classReminder" />
        </ReminderCard>

        <ReminderCard
          title={translate("paymentTitle")}
          description={translate("paymentHint")}
          enabled={toggles.payment}
          toggleLabel={translate("paymentEnable")}
          toggleName="paymentRemindersEnabled"
          onToggle={(value) => setToggle("payment", value)}
        >
          <div className="grid max-w-xs gap-3">
            <FormField
              label={translate("paymentDays")}
              htmlFor="paymentReminderDaysBeforeDue"
              helpText={translate("paymentDaysHint")}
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
              helpText={translate("paymentOverdueHint")}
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
          <TemplateLink template="paymentReminder" />
        </ReminderCard>

        <ReminderCard
          title={translate("birthdayTitle")}
          description={translate("birthdayHint")}
          enabled={toggles.birthday}
          toggleLabel={translate("birthdayEnable")}
          toggleName="birthdayEmailsEnabled"
          onToggle={(value) => setToggle("birthday", value)}
        >
          <TemplateLink template="birthday" />
        </ReminderCard>

        <ReminderCard
          title={translate("trialTitle")}
          description={translate("trialHint")}
          enabled={toggles.trial}
          toggleLabel={translate("trialEnable")}
          toggleName="trialFollowUpsEnabled"
          onToggle={(value) => setToggle("trial", value)}
        >
          <div className="max-w-xs">
            <FormField
              label={translate("trialDays")}
              htmlFor="trialFollowUpDaysAfterJoin"
              helpText={translate("trialDaysHint")}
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
          <TemplateLink template="trialFollowUp" />
        </ReminderCard>

        <ReminderCard
          title={translate("bookingTitle")}
          description={translate("bookingHint")}
          enabled={toggles.booking}
          toggleLabel={translate("bookingEnable")}
          toggleName="bookingConfirmationsEnabled"
          onToggle={(value) => setToggle("booking", value)}
        >
          <TemplateLink template="booking" />
        </ReminderCard>

        <ReminderCard
          title={translate("staffTitle")}
          description={translate("staffHint")}
          enabled={toggles.staff}
          toggleLabel={translate("staffEnable")}
          toggleName="bookingStaffAlertsEnabled"
          onToggle={(value) => setToggle("staff", value)}
        >
          <div className="max-w-md">
            <RecipientListField
              label={translate("staffRecipients")}
              htmlFor="bookingStaffAlertRecipients"
              name="bookingStaffAlertRecipients"
              value={staffRecipients}
              onChange={setStaffRecipients}
              placeholder={translate("staffRecipientsPlaceholder")}
              helpText={translate("staffRecipientsHint")}
            />
          </div>
          <TemplateLink template="bookingStaff" />
        </ReminderCard>

        <ReminderCard
          title={translate("agreementTitle")}
          description={translate("agreementHint")}
          enabled={toggles.agreement}
          toggleLabel={translate("agreementEnable")}
          toggleName="agreementRemindersEnabled"
          onToggle={(value) => setToggle("agreement", value)}
        >
          <TemplateLink template="agreementReminder" />
        </ReminderCard>

        <ReminderCard
          title={translate("verificationTitle")}
          description={translate("verificationHint")}
          enabled={toggles.verification}
          toggleLabel={translate("verificationEnable")}
          toggleName="verificationRemindersEnabled"
          onToggle={(value) => setToggle("verification", value)}
        >
          <div className="grid max-w-md gap-3">
            <div className="max-w-xs">
              <FormField
                label={translate("verificationDays")}
                htmlFor="verificationReminderDaysBefore"
                helpText={translate("verificationDaysHint")}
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
            <RecipientListField
              label={translate("verificationRecipients")}
              htmlFor="verificationReminderRecipients"
              name="verificationReminderRecipients"
              value={verificationRecipients}
              onChange={setVerificationRecipients}
              placeholder={translate("verificationRecipientsPlaceholder")}
              helpText={translate("verificationRecipientsHint")}
            />
          </div>
          <TemplateLink template="verificationReminder" />
        </ReminderCard>
      </div>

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
      <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4">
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
