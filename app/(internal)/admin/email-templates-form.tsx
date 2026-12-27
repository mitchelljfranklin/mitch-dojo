"use client";

import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useTranslations } from "next-intl";
import { RotateCcw, Save, Send } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { InfoCallout } from "@/components/info-callout";
import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  applySampleTemplateData,
  getTemplateDefinition,
  insertTokenAtSelection,
  isEditableTemplateKey,
  TEMPLATE_DEFINITIONS,
  TEMPLATE_GROUPS,
  type EditableTemplateKey,
} from "@/lib/settings/email-templates";

import {
  resetEmailTemplatesAction,
  saveEmailTemplatesAction,
  sendCommunicationSampleAction,
} from "./actions";

type TemplateValues = {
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

type EmailTemplatesFormProps = {
  templates: TemplateValues;
  organizationName: string;
  initialTemplate?: string;
};

type SettingsActionState = { ok: boolean; message: string } | undefined;

export function EmailTemplatesForm(props: EmailTemplatesFormProps) {
  const translate = useTranslations("Admin.templates");
  const requestedTemplate: EditableTemplateKey | null =
    props.initialTemplate && isEditableTemplateKey(props.initialTemplate)
      ? props.initialTemplate
      : null;
  const [selectedTemplate, setSelectedTemplate] = useState<EditableTemplateKey>(
    requestedTemplate ?? "classReminder",
  );
  const [dirty, setDirty] = useState(false);
  const handleDirtyChange = useCallback((value: boolean) => {
    setDirty(value);
  }, []);
  const fingerprint = JSON.stringify(props);

  const [pendingSwitch, setPendingSwitch] =
    useState<EditableTemplateKey | null>(null);
  const [lastRequestedTemplate, setLastRequestedTemplate] =
    useState<EditableTemplateKey | null>(requestedTemplate);

  if (lastRequestedTemplate !== requestedTemplate) {
    setLastRequestedTemplate(requestedTemplate);
    if (requestedTemplate && requestedTemplate !== selectedTemplate) {
      if (dirty) {
        setPendingSwitch(requestedTemplate);
      } else {
        setSelectedTemplate(requestedTemplate);
        setDirty(false);
      }
    }
  }

  function selectTemplate(template: EditableTemplateKey) {
    if (template === selectedTemplate) return;
    if (dirty) {
      setPendingSwitch(template);
      return;
    }
    setSelectedTemplate(template);
    setDirty(false);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
      <SectionCard
        title={translate("pickerTitle")}
        description={translate("pickerHint")}
      >
        <nav
          className="flex flex-col gap-4"
          aria-label={translate("pickerTitle")}
        >
          {TEMPLATE_GROUPS.map((group) => (
            <div key={group} className="flex flex-col gap-1.5">
              <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                {translate(`groups.${group}`)}
              </p>
              <ul className="flex flex-col gap-1">
                {TEMPLATE_DEFINITIONS.filter(
                  (template) => template.group === group,
                ).map((template) => {
                  const selected = template.key === selectedTemplate;
                  return (
                    <li key={template.key}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => selectTemplate(template.key)}
                        className={
                          selected
                            ? "bg-primary/10 text-primary-text focus-visible:ring-ring/50 w-full rounded-lg px-3 py-2 text-start text-sm font-semibold outline-none focus-visible:ring-2"
                            : "hover:bg-accent focus-visible:ring-ring/50 text-muted-foreground w-full rounded-lg px-3 py-2 text-start text-sm outline-none focus-visible:ring-2"
                        }
                      >
                        {translate(`names.${template.key}`)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </SectionCard>

      <EmailTemplateEditor
        key={`${fingerprint}:${selectedTemplate}`}
        selectedTemplate={selectedTemplate}
        templates={props.templates}
        organizationName={props.organizationName}
        onDirtyChange={handleDirtyChange}
      />
      <ConfirmDialog
        open={pendingSwitch !== null}
        onOpenChange={(open) => {
          if (!open) setPendingSwitch(null);
        }}
        title={translate("unsavedSwitchTitle")}
        description={translate("unsavedSwitch")}
        confirmLabel={translate("unsavedSwitchConfirm")}
        variant="default"
        onConfirm={() => {
          if (pendingSwitch) {
            setSelectedTemplate(pendingSwitch);
            setDirty(false);
          }
          setPendingSwitch(null);
        }}
      />
    </div>
  );
}

function EmailTemplateEditor({
  selectedTemplate,
  templates,
  organizationName,
  onDirtyChange,
}: {
  selectedTemplate: EditableTemplateKey;
  templates: TemplateValues;
  organizationName: string;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const translate = useTranslations("Admin.templates");
  const subjectName = `${selectedTemplate}Subject` as const;
  const bodyName = `${selectedTemplate}Body` as const;
  const definition = getTemplateDefinition(selectedTemplate);

  const [subject, setSubject] = useState(templates[subjectName]);
  const [body, setBody] = useState(templates[bodyName]);
  const dirty =
    subject !== templates[subjectName] || body !== templates[bodyName];
  const [lastFocused, setLastFocused] = useState<"subject" | "body">("body");

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    return () => onDirtyChange(false);
  }, [onDirtyChange]);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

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

  const [resetState, resetAction, isResetting] = useActionState<
    SettingsActionState,
    FormData
  >(resetEmailTemplatesAction, undefined);
  useActionFeedback(resetState);

  function insertToken(token: string) {
    const targetRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null> =
      lastFocused === "subject" ? subjectRef : bodyRef;
    const target = targetRef.current;
    const currentValue = lastFocused === "subject" ? subject : body;
    const selectionStart = target?.selectionStart ?? currentValue.length;
    const selectionEnd = target?.selectionEnd ?? currentValue.length;
    const result = insertTokenAtSelection(
      currentValue,
      token,
      selectionStart,
      selectionEnd,
    );
    if (lastFocused === "subject") {
      setSubject(result.value);
    } else {
      setBody(result.value);
    }
    window.requestAnimationFrame(() => {
      target?.focus();
      target?.setSelectionRange(result.cursor, result.cursor);
    });
  }

  const templateName = translate(`names.${selectedTemplate}`);
  const previewSubject = applySampleTemplateData(subject, organizationName);
  const previewBody = applySampleTemplateData(body, organizationName);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <ActionForm action={formAction} className="flex flex-col gap-4">
            <SectionCard
              title={templateName}
              actions={
                <Badge variant="secondary">
                  {translate(`groups.${definition.group}`)}
                </Badge>
              }
            >
              <div className="flex flex-col gap-4">
                <FormField
                  label={translate(`labels.${subjectName}`)}
                  htmlFor={subjectName}
                  helpText={translate("placeholders", {
                    fields: definition.tokens
                      .map((token) => `{{${token}}}`)
                      .join(", "),
                  })}
                >
                  <Input
                    ref={subjectRef}
                    id={subjectName}
                    name={subjectName}
                    value={subject}
                    onChange={(event) => setSubject(event.target.value)}
                    onFocus={() => setLastFocused("subject")}
                  />
                </FormField>
                <FormField
                  label={translate(`labels.${bodyName}`)}
                  htmlFor={bodyName}
                >
                  <Textarea
                    ref={bodyRef}
                    id={bodyName}
                    name={bodyName}
                    rows={8}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    onFocus={() => setLastFocused("body")}
                  />
                </FormField>
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">
                      {translate("tokenTitle")}
                    </p>
                    <span
                      className="text-muted-foreground text-xs"
                      aria-live="polite"
                    >
                      {translate("tokenTarget", {
                        field:
                          lastFocused === "subject"
                            ? translate("previewSubject")
                            : translate("previewBody"),
                      })}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {translate("tokenHint")}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {definition.tokens.map((token) => (
                      <Button
                        key={token}
                        type="button"
                        variant="outline"
                        size="sm"
                        className="font-mono text-xs"
                        onClick={() => insertToken(token)}
                      >
                        {`{{${token}}}`}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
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
            {resetState && !resetState.ok ? (
              <p className="text-destructive-text text-sm" role="alert">
                {resetState.message}
              </p>
            ) : null}
            {resetState && resetState.ok ? (
              <p className="text-success-text text-sm" role="status">
                {resetState.message}
              </p>
            ) : null}
            <div className="border-border/60 flex flex-wrap items-center justify-end gap-2 border-t pt-4">
              <ConfirmDialog
                title={translate("resetTitle")}
                description={translate("resetDescription")}
                confirmLabel={translate("resetConfirm")}
                onConfirm={() => {
                  startTransition(() => {
                    resetAction(new FormData());
                  });
                }}
                confirmDisabled={isResetting || isPending}
              >
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isResetting || isPending}
                >
                  <RotateCcw aria-hidden="true" className="size-4" />
                  {isResetting ? translate("resetting") : translate("reset")}
                </Button>
              </ConfirmDialog>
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

          <ActionForm action={testAction}>
            <SectionCard
              title={translate("sampleTitle")}
              description={translate("sampleHint")}
            >
              <div className="flex max-w-xl flex-col gap-3">
                <InfoCallout tone="info">
                  {translate("sampleFor", { name: templateName })}
                </InfoCallout>
                <p className="text-muted-foreground text-xs">
                  {translate("sampleSavedNote")}
                </p>
                <input
                  type="hidden"
                  name="templateKey"
                  value={selectedTemplate}
                />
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
              </div>
            </SectionCard>
          </ActionForm>
        </div>

        <aside className="min-w-0">
          <SectionCard
            title={translate("previewTitle")}
            description={translate("previewDescription")}
          >
            <div className="flex flex-col gap-4 text-sm">
              <div className="flex flex-col gap-1">
                <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("previewSubject")}
                </p>
                <p className="font-semibold break-words" dir="auto">
                  {previewSubject}
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("previewBody")}
                </p>
                <p
                  className="bg-muted/40 border-border/60 rounded-lg border p-3 break-words whitespace-pre-wrap"
                  dir="auto"
                >
                  {previewBody}
                </p>
              </div>
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
