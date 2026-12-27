"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Loader2,
  MapPin,
  Receipt,
  Save,
  Send,
  Tag,
  Users,
} from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { SectionCard } from "@/components/section-card";
import { InfoCallout } from "@/components/info-callout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  createCampaignAction,
  previewCampaignAudienceAction,
  type CampaignActionState,
} from "@/lib/actions/campaigns";
import type { CampaignAudiencePreview } from "@/lib/db/campaigns";
import {
  CAMPAIGN_TOKEN_KEYS,
  replaceCampaignTokens,
} from "@/lib/campaign-tokens";
import { localeDirection } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };

type CampaignComposerProps = {
  locations: Option[];
  disciplines: Option[];
  courses: Option[];
  schoolName: string;
  logoUrl: string | null;
  defaultLocale: string;
  initialPreview: CampaignAudiencePreview;
};

const AUDIENCE_VALUES = [
  "ALL",
  "LOCATION",
  "DISCIPLINE",
  "COURSE",
  "OVERDUE",
] as const;

type AudienceValue = (typeof AUDIENCE_VALUES)[number];

const AUDIENCE_ICONS: Record<AudienceValue, typeof Users> = {
  ALL: Users,
  LOCATION: MapPin,
  DISCIPLINE: Tag,
  COURSE: BookOpen,
  OVERDUE: Receipt,
};

function localeName(locale: string, displayLocale: string): string {
  try {
    return (
      new Intl.DisplayNames([displayLocale], { type: "language" }).of(locale) ??
      locale
    );
  } catch {
    return locale;
  }
}

function needsAudienceRef(audience: AudienceValue): boolean {
  return (
    audience === "LOCATION" ||
    audience === "DISCIPLINE" ||
    audience === "COURSE"
  );
}

function CampaignForm({
  locations,
  disciplines,
  courses,
  schoolName,
  logoUrl,
  defaultLocale,
  initialPreview,
  state,
  formAction,
  isPending,
}: CampaignComposerProps & {
  state: CampaignActionState;
  formAction: (formData: FormData) => void;
  isPending: boolean;
}) {
  const translate = useTranslations("Admin.campaigns");
  const translateErrors = useTranslations("Admin.campaigns.errors");
  const activeLocale = useLocale();
  const isRtl = localeDirection(activeLocale) === "rtl";
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [audienceType, setAudienceType] = useState<AudienceValue>("ALL");
  const [audienceRefId, setAudienceRefId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState<CampaignAudiencePreview | null>(
    initialPreview,
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousStepRef = useRef(step);
  const audienceButtonsRef = useRef<Array<HTMLButtonElement | null>>([]);

  const refOptions =
    audienceType === "LOCATION"
      ? locations
      : audienceType === "DISCIPLINE"
        ? disciplines
        : audienceType === "COURSE"
          ? courses
          : [];
  const requiresRef = needsAudienceRef(audienceType);
  const targetName = refOptions.find(
    (option) => option.id === audienceRefId,
  )?.name;

  useEffect(() => {
    if (requiresRef && !audienceRefId) return;
    let cancelled = false;
    async function loadPreview() {
      await Promise.resolve();
      if (cancelled) return;
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const result = await previewCampaignAudienceAction({
          audienceType,
          audienceRefId: requiresRef ? audienceRefId : null,
        });
        if (cancelled) return;
        if ("error" in result) {
          setPreview(null);
          setPreviewError(result.error);
        } else {
          setPreview(result.preview);
        }
      } catch {
        if (cancelled) return;
        setPreview(null);
        setPreviewError(translate("composer.previewFailed"));
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }
    void loadPreview();
    return () => {
      cancelled = true;
    };
  }, [audienceType, audienceRefId, requiresRef, translate]);

  useEffect(() => {
    if (previousStepRef.current === step) return;
    previousStepRef.current = step;
    stepHeadingRef.current?.focus();
  }, [step]);

  function selectAudience(next: AudienceValue) {
    setAudienceType(next);
    setAudienceRefId("");
    setStepError(null);
    setPreview(null);
    setPreviewError(null);
    setPreviewLoading(false);
  }

  function handleAudienceKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const forwardKey = isRtl ? "ArrowLeft" : "ArrowRight";
    const backwardKey = isRtl ? "ArrowRight" : "ArrowLeft";
    let nextIndex: number | null = null;
    if (event.key === forwardKey || event.key === "ArrowDown") {
      nextIndex = (index + 1) % AUDIENCE_VALUES.length;
    } else if (event.key === backwardKey || event.key === "ArrowUp") {
      nextIndex =
        (index - 1 + AUDIENCE_VALUES.length) % AUDIENCE_VALUES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = AUDIENCE_VALUES.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    selectAudience(AUDIENCE_VALUES[nextIndex]!);
    requestAnimationFrame(() => audienceButtonsRef.current[nextIndex]?.focus());
  }

  function goToContent() {
    if (requiresRef && !audienceRefId) {
      setStepError(translateErrors("target"));
      document.getElementById("campaign-ref")?.focus();
      return;
    }
    setStepError(null);
    setStep(2);
  }

  function goToReview() {
    if (subject.trim().length === 0) {
      setStepError(translate("composer.subjectRequired"));
      subjectRef.current?.focus();
      return;
    }
    if (body.trim().length === 0) {
      setStepError(translate("composer.bodyRequired"));
      bodyRef.current?.focus();
      return;
    }
    setStepError(null);
    setStep(3);
  }

  function insertToken(key: string) {
    const token = `{{${key}}}`;
    const textarea = bodyRef.current;
    const start = textarea?.selectionStart ?? body.length;
    const end = textarea?.selectionEnd ?? body.length;
    setBody(body.slice(0, start) + token + body.slice(end));
    requestAnimationFrame(() => {
      textarea?.focus();
      const nextCursor = start + token.length;
      textarea?.setSelectionRange(nextCursor, nextCursor);
    });
  }

  const sampleTokens = {
    studentName:
      preview?.sample?.studentName ?? translate("livePreview.sampleName"),
    appName: schoolName,
    locationName: preview?.sample?.locationName || schoolName,
  };
  const renderedSubject = replaceCampaignTokens(
    subject.trim() || translate("livePreview.subjectFallback"),
    sampleTokens,
  );
  const renderedBody = replaceCampaignTokens(
    body.trim() || translate("livePreview.bodyFallback"),
    sampleTokens,
  );
  const audienceLabel = targetName
    ? `${translate(`audiences.${audienceType}`)} · ${targetName}`
    : translate(`audiences.${audienceType}`);

  const steps = [
    { number: 1 as const, label: translate("steps.audience") },
    { number: 2 as const, label: translate("steps.content") },
    { number: 3 as const, label: translate("steps.review") },
  ];

  return (
    <ActionForm
      action={formAction}
      className="grid gap-6 lg:grid-cols-3 lg:items-start"
    >
      <input type="hidden" name="audienceType" value={audienceType} />
      {requiresRef ? (
        <input type="hidden" name="audienceRefId" value={audienceRefId} />
      ) : null}
      <input type="hidden" name="subject" value={subject} />
      <input type="hidden" name="body" value={body} />

      <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
        <SectionCard
          title={translate("composerTitle")}
          description={translate("composer.frozenHint")}
        >
          <ol className="mb-6 flex flex-wrap items-center gap-2">
            {steps.map((item, index) => {
              const isActive = step === item.number;
              const isComplete = step > item.number;
              return (
                <li key={item.number} className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={item.number > step}
                    aria-current={isActive ? "step" : undefined}
                    onClick={() => {
                      if (item.number < step) setStep(item.number);
                    }}
                    className={cn(
                      "focus-visible:ring-ring/50 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-2 disabled:cursor-default",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : isComplete
                          ? "bg-success/10 text-success-text"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-5 place-items-center rounded-full text-xs font-semibold tabular-nums",
                        isActive
                          ? "bg-primary-foreground/20"
                          : "bg-background/60",
                      )}
                    >
                      {isComplete ? (
                        <Check aria-hidden="true" className="size-3" />
                      ) : (
                        item.number
                      )}
                    </span>
                    {item.label}
                  </button>
                  {index < steps.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="bg-border h-px w-4 sm:w-8"
                    />
                  ) : null}
                </li>
              );
            })}
          </ol>

          {step === 1 ? (
            <div className="flex flex-col gap-4">
              <div>
                <h2
                  ref={stepHeadingRef}
                  tabIndex={-1}
                  className="mb-2 text-sm font-semibold outline-none"
                >
                  {translate("composer.chooseAudience")}
                </h2>
                <div
                  role="radiogroup"
                  aria-label={translate("audience")}
                  className="grid gap-3 sm:grid-cols-2"
                >
                  {AUDIENCE_VALUES.map((value, index) => {
                    const Icon = AUDIENCE_ICONS[value];
                    const selected = audienceType === value;
                    return (
                      <button
                        key={value}
                        ref={(node) => {
                          audienceButtonsRef.current[index] = node;
                        }}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        tabIndex={selected ? 0 : -1}
                        onKeyDown={(event) =>
                          handleAudienceKeyDown(event, index)
                        }
                        onClick={() => selectAudience(value)}
                        className={cn(
                          "focus-visible:ring-ring/50 flex items-start gap-3 rounded-lg border p-3 text-start outline-none focus-visible:ring-2",
                          selected
                            ? "border-primary bg-primary/5"
                            : "border-border/60 hover:bg-muted/40",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
                            selected
                              ? "bg-primary/10 text-primary-text"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          <Icon aria-hidden="true" className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">
                            {translate(`audiences.${value}`)}
                          </span>
                          <span className="text-muted-foreground block text-xs">
                            {translate(`audienceHints.${value}`)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {requiresRef ? (
                <FormField label={translate("target")} htmlFor="campaign-ref">
                  <select
                    id="campaign-ref"
                    required
                    value={audienceRefId}
                    onChange={(event) => {
                      setAudienceRefId(event.target.value);
                      setStepError(null);
                    }}
                    className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
                  >
                    <option value="" disabled>
                      {translate("composer.pickTarget")}
                    </option>
                    {refOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : null}

              <div
                className="bg-muted/30 rounded-lg border p-3 text-sm"
                aria-live="polite"
              >
                {previewLoading ? (
                  <span className="text-muted-foreground flex items-center gap-2 text-xs">
                    <Loader2
                      aria-hidden="true"
                      className="size-4 animate-spin"
                    />
                    {translate("composer.previewLoading")}
                  </span>
                ) : previewError ? (
                  <span className="text-destructive-text text-xs" role="alert">
                    {previewError}
                  </span>
                ) : preview ? (
                  <div className="flex flex-col gap-1">
                    <span className="font-medium">
                      {translate("composer.recipientCount", {
                        count: preview.recipientCount,
                      })}
                    </span>
                    {preview.recipientCount === 0 ? (
                      <span className="text-muted-foreground text-xs">
                        {translate("composer.noRecipients")}
                      </span>
                    ) : null}
                    <span className="text-muted-foreground text-xs">
                      {translate("composer.optedOutSkipped", {
                        count: preview.optedOutCount,
                      })}
                      {" · "}
                      {translate("composer.duplicatesRemoved", {
                        count: preview.duplicateCount,
                      })}
                      {preview.missingEmailCount > 0
                        ? ` · ${translate("composer.missingEmail", {
                            count: preview.missingEmailCount,
                          })}`
                        : ""}
                    </span>
                  </div>
                ) : null}
              </div>

              {stepError ? (
                <p className="text-destructive-text text-sm" role="alert">
                  {stepError}
                </p>
              ) : null}

              <div className="border-border/60 flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                <Button type="button" onClick={goToContent}>
                  {translate("composer.nextContent")}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 rtl:rotate-180"
                  />
                </Button>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="flex flex-col gap-4">
              <h2 ref={stepHeadingRef} tabIndex={-1} className="sr-only">
                {translate("steps.content")}
              </h2>
              <FormField
                label={translate("subject")}
                htmlFor="campaign-subject"
              >
                <Input
                  ref={subjectRef}
                  id="campaign-subject"
                  required
                  maxLength={150}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder={translate("subjectPlaceholder")}
                />
              </FormField>

              <FormField
                label={translate("message")}
                htmlFor="campaign-body"
                helpText={translate("messageHint")}
              >
                <Textarea
                  id="campaign-body"
                  ref={bodyRef}
                  rows={8}
                  required
                  maxLength={5000}
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  placeholder={translate("messagePlaceholder")}
                />
              </FormField>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  {translate("composer.insertToken")}
                </span>
                {CAMPAIGN_TOKEN_KEYS.map((key) => (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant="outline"
                    title={translate(`tokenHints.${key}`)}
                    onClick={() => insertToken(key)}
                  >
                    <span className="font-mono text-xs">{`{{${key}}}`}</span>
                  </Button>
                ))}
              </div>

              {stepError ? (
                <p className="text-destructive-text text-sm" role="alert">
                  {stepError}
                </p>
              ) : null}

              {state && "error" in state ? (
                <p className="text-destructive-text text-sm" role="alert">
                  {state.error}
                </p>
              ) : null}

              <div className="border-border/60 flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setStepError(null);
                    setStep(1);
                  }}
                >
                  <ArrowLeft
                    aria-hidden="true"
                    className="size-4 rtl:rotate-180"
                  />
                  {translate("composer.back")}
                </Button>
                <SubmitButton
                  type="submit"
                  name="intent"
                  value="DRAFT"
                  variant="outline"
                  pending={isPending}
                  disabled={isPending}
                  icon={<Save aria-hidden="true" className="size-4" />}
                >
                  {isPending
                    ? translate("composer.savingDraft")
                    : translate("composer.saveDraft")}
                </SubmitButton>
                <Button type="button" onClick={goToReview}>
                  {translate("composer.nextReview")}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 rtl:rotate-180"
                  />
                </Button>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="flex flex-col gap-4">
              <h2 ref={stepHeadingRef} tabIndex={-1} className="sr-only">
                {translate("steps.review")}
              </h2>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                    {translate("audience")}
                  </dt>
                  <dd className="mt-1 font-medium" dir="auto">
                    {audienceLabel}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                    {translate("detail.recipients")}
                  </dt>
                  <dd className="mt-1 font-medium tabular-nums">
                    {translate("composer.recipientCount", {
                      count: preview?.recipientCount ?? 0,
                    })}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                    {translate("subject")}
                  </dt>
                  <dd className="mt-1 font-medium" dir="auto">
                    {subject}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                    {translate("message")}
                  </dt>
                  <dd
                    className="bg-muted/30 mt-1 rounded-lg border p-3 whitespace-pre-wrap"
                    dir="auto"
                  >
                    {body}
                  </dd>
                </div>
              </dl>

              {preview ? (
                <p className="text-muted-foreground text-xs">
                  {translate("composer.optedOutSkipped", {
                    count: preview.optedOutCount,
                  })}
                  {" · "}
                  {translate("composer.duplicatesRemoved", {
                    count: preview.duplicateCount,
                  })}
                </p>
              ) : null}

              <InfoCallout tone="neutral">
                {translate("composer.reviewHint")}
              </InfoCallout>

              {stepError ? (
                <p className="text-destructive-text text-sm" role="alert">
                  {stepError}
                </p>
              ) : null}
              {state && "error" in state ? (
                <p className="text-destructive-text text-sm" role="alert">
                  {state.error}
                </p>
              ) : null}

              <div className="border-border/60 flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setStepError(null);
                    setStep(2);
                  }}
                >
                  <ArrowLeft
                    aria-hidden="true"
                    className="size-4 rtl:rotate-180"
                  />
                  {translate("composer.back")}
                </Button>
                <SubmitButton
                  type="submit"
                  name="intent"
                  value="DRAFT"
                  variant="outline"
                  pending={isPending}
                  disabled={isPending}
                  icon={<Save aria-hidden="true" className="size-4" />}
                >
                  {translate("composer.saveDraft")}
                </SubmitButton>
                <SubmitButton
                  type="submit"
                  name="intent"
                  value="QUEUE"
                  pending={isPending}
                  disabled={isPending}
                  icon={<Send aria-hidden="true" className="size-4" />}
                >
                  {isPending ? translate("queueing") : translate("queue")}
                </SubmitButton>
              </div>
            </div>
          ) : null}
        </SectionCard>
      </div>

      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[calc(var(--app-header-height)+1rem)]">
        <SectionCard title={translate("livePreview.title")}>
          <div className="overflow-hidden rounded-lg border">
            <div className="border-b p-3">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt=""
                  className="mb-2 h-8 w-auto max-w-[140px] object-contain"
                />
              ) : null}
              <div className="text-muted-foreground text-xs">
                {translate("livePreview.from", { name: schoolName })}
              </div>
              <div
                className="mt-1 text-sm font-semibold break-words"
                dir="auto"
              >
                {renderedSubject}
              </div>
            </div>
            <div className="p-3 text-sm">
              <p className="break-words whitespace-pre-wrap" dir="auto">
                {renderedBody}
              </p>
            </div>
            <div className="bg-muted/30 border-t px-3 py-2 text-xs">
              <span className="text-muted-foreground" dir="auto">
                {schoolName} · {localeName(defaultLocale, activeLocale)}
              </span>
            </div>
          </div>
          <p className="text-muted-foreground mt-3 text-xs">
            {translate("livePreview.note")}
          </p>
        </SectionCard>
        <InfoCallout tone="neutral" title={translate("notes.title")}>
          {translate("notes.body")}
        </InfoCallout>
      </aside>
    </ActionForm>
  );
}

export function CampaignComposer(props: CampaignComposerProps) {
  const [state, formAction, isPending] = useActionState<
    CampaignActionState,
    FormData
  >(createCampaignAction, undefined);
  useActionFeedback(state);
  const [resetVersion, setResetVersion] = useState(0);
  const lastResetToken = useRef("");
  useEffect(() => {
    const token = state && "resetToken" in state ? state.resetToken : undefined;
    if (!token || token === lastResetToken.current) return;
    lastResetToken.current = token;
    setResetVersion((version) => version + 1);
  }, [state]);

  return (
    <CampaignForm
      key={resetVersion}
      {...props}
      state={state}
      formAction={formAction}
      isPending={isPending}
    />
  );
}
