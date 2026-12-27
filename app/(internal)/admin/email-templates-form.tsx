"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Save, Send } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import {
  saveEmailTemplatesAction,
  sendCommunicationSampleAction,
} from "./actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";

type EmailTemplatesFormProps = {
  templates: {
    classReminderSubject: string;
    classReminderBody: string;
    paymentReminderSubject: string;
    paymentReminderBody: string;
    birthdaySubject: string;
    birthdayBody: string;
    bookingSubject: string;
    bookingBody: string;
    bookingStaffSubject: string;
    bookingStaffBody: string;
    gradingInviteSubject: string;
    gradingInviteBody: string;
    trialFollowUpSubject: string;
    trialFollowUpBody: string;
    agreementReminderSubject: string;
    agreementReminderBody: string;
    verificationReminderSubject: string;
    verificationReminderBody: string;
  };
};

type SettingsActionState = { ok: boolean; message: string } | undefined;

const TEMPLATE_FIELDS = [
  {
    key: "classReminder",
    placeholders: "{{studentName}}, {{className}}, {{classTime}}, {{appName}}",
  },
  {
    key: "paymentReminder",
    placeholders:
      "{{studentName}}, {{invoiceNumber}}, {{dueDate}}, {{appName}}",
  },
  {
    key: "birthday",
    placeholders: "{{studentName}}, {{appName}}",
  },
  {
    key: "booking",
    placeholders: "{{studentName}}, {{className}}, {{classTime}}, {{appName}}",
  },
  {
    key: "bookingStaff",
    placeholders:
      "{{studentName}}, {{bookingFor}}, {{contact}}, {{className}}, {{classTime}}, {{appName}}",
  },
  {
    key: "gradingInvite",
    placeholders:
      "{{studentName}}, {{disciplineName}}, {{eventName}}, {{eventDate}}, {{appName}}",
  },
  {
    key: "trialFollowUp",
    placeholders: "{{studentName}}, {{trialDays}}, {{appName}}",
  },
  {
    key: "agreementReminder",
    placeholders: "{{studentName}}, {{documentTitle}}, {{appName}}",
  },
  {
    key: "verificationReminder",
    placeholders:
      "{{trainerName}}, {{verificationName}}, {{expiryDate}}, {{appName}}",
  },
] as const;

export function EmailTemplatesForm(props: EmailTemplatesFormProps) {
  const fingerprint = JSON.stringify(props);
  return <EmailTemplatesFormInner key={fingerprint} {...props} />;
}

function EmailTemplatesFormInner({ templates }: EmailTemplatesFormProps) {
  const translate = useTranslations("Admin.templates");
  const [state, formAction, isPending] = useActionState<
    SettingsActionState,
    FormData
  >(saveEmailTemplatesAction, undefined);
  useActionFeedback(state);

  const [testState, testAction, isTesting] = useActionState<
    SettingsActionState,
    FormData
  >(sendCommunicationSampleAction, undefined);
  useActionFeedback(testState);

  return (
    <div className="flex flex-col gap-8">
      <ActionForm action={formAction} className="flex flex-col gap-6">
        <div className="grid gap-6 lg:grid-cols-2">
          {TEMPLATE_FIELDS.map((template) => {
            const subjectName = `${template.key}Subject` as const;
            const bodyName = `${template.key}Body` as const;
            return (
              <div
                key={template.key}
                className="border-border/60 flex min-w-0 flex-col gap-4 rounded-lg border p-4"
              >
                <FormField
                  label={translate(`labels.${subjectName}`)}
                  htmlFor={subjectName}
                  helpText={translate("placeholders", {
                    fields: template.placeholders,
                  })}
                >
                  <Input
                    id={subjectName}
                    name={subjectName}
                    defaultValue={templates[subjectName]}
                  />
                </FormField>
                <FormField
                  label={translate(`labels.${bodyName}`)}
                  htmlFor={bodyName}
                >
                  <Textarea
                    id={bodyName}
                    name={bodyName}
                    rows={4}
                    defaultValue={templates[bodyName]}
                  />
                </FormField>
              </div>
            );
          })}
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

      <ActionForm
        action={testAction}
        className="border-border/60 flex max-w-md flex-col gap-4 border-t pt-6"
      >
        <div>
          <h3 className="text-sm font-semibold">{translate("sampleTitle")}</h3>
          <p className="text-muted-foreground text-xs">
            {translate("sampleHint")}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <FormField
              label={translate("recipient")}
              htmlFor="sample-recipient"
            >
              <Input
                id="sample-recipient"
                name="recipient"
                type="email"
                placeholder={translate("recipientPlaceholder")}
                required
              />
            </FormField>
          </div>
          <SubmitButton
            type="submit"
            variant="outline"
            pending={isTesting}
            disabled={isTesting}
            icon={<Send aria-hidden="true" className="size-4" />}
          >
            {isTesting ? translate("sending") : translate("send")}
          </SubmitButton>
        </div>
        {testState && !testState.ok ? (
          <p className="text-destructive-text text-sm" role="alert">
            {testState.message}
          </p>
        ) : null}
        {testState && testState.ok ? (
          <p className="text-success-text text-sm" role="status">
            {testState.message}
          </p>
        ) : null}
      </ActionForm>
    </div>
  );
}
