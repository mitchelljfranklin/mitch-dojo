"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useTranslations } from "next-intl";
import {
  CalendarDays,
  CheckCircle2,
  Mail,
  Monitor,
  Palette,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Link as UiLink } from "@/components/ui/link";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { SettingsSection } from "@/components/settings-section";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  accentForDarkBackground,
  foregroundFor,
  textColorForTint,
} from "@/lib/theme-colors";
import { cn } from "@/lib/utils";
import { saveAppearanceSettings, type SettingsActionState } from "./actions";

type AppearanceFormProps = {
  organizationName: string;
  primaryHex: string;
  secondaryHex: string;
  hasLogo: boolean;
  logoKey: string;
  hasLogoDark: boolean;
  logoDarkKey: string;
  emailLogoVariant: string;
  borderRadius: number;
  pageWidth: string;
  bookingHeadline: string;
  bookingDescription: string;
};

type PageWidthValue = "constrained" | "wide" | "full";

const WIDTH_MODES: PageWidthValue[] = ["constrained", "wide", "full"];

const PREVIEW_WIDTH_CLASS: Record<PageWidthValue, string> = {
  constrained: "max-w-56",
  wide: "max-w-80",
  full: "max-w-full",
};

function normalizeHex(value: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#0a0a0a";
}

function ColorField({
  label,
  description,
  value,
  onChange,
  defaultHex,
  name,
}: {
  label: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
  defaultHex: string;
  name: string;
}) {
  const translate = useTranslations("Admin.appearance");

  return (
    <FormField label={label} htmlFor={name} helpText={description}>
      {(controlProps) => (
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="color"
            aria-label={label}
            value={normalizeHex(value)}
            onChange={(event) => onChange(event.target.value)}
            className="border-input bg-background h-9 w-14 cursor-pointer rounded-md border p-1"
          />
          <Input
            {...controlProps}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="w-32 font-mono"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onChange(defaultHex)}
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {translate("colors.reset")}
          </Button>
        </div>
      )}
    </FormField>
  );
}

export function AppearanceForm(props: AppearanceFormProps) {
  const fingerprint = JSON.stringify(props);
  const [state, action, isPending] = useActionState(
    saveAppearanceSettings,
    undefined,
  );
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
    <AppearanceFormInner
      key={`${fingerprint}:${resetVersion}`}
      {...props}
      state={state}
      action={action}
      isPending={isPending}
    />
  );
}

function AppearanceFormInner({
  organizationName,
  primaryHex,
  secondaryHex,
  hasLogo,
  logoKey,
  hasLogoDark,
  logoDarkKey,
  emailLogoVariant,
  borderRadius,
  pageWidth,
  bookingHeadline,
  bookingDescription,
  state,
  action,
  isPending,
}: AppearanceFormProps & {
  state: SettingsActionState;
  action: (formData: FormData) => void;
  isPending: boolean;
}) {
  const translate = useTranslations("Admin.appearance");
  const translateCommon = useTranslations("Common");
  useEffect(() => {
    if (!state) return;
    for (const id of [
      "removeLogoInput",
      "removeLogoDarkInput",
      "resetAppearanceInput",
    ]) {
      const input = document.getElementById(id) as HTMLInputElement | null;
      if (input) input.value = "false";
    }
  }, [state]);

  const [previewMode, setPreviewMode] = useState<"light" | "dark">("light");
  const [primaryColor, setPrimaryColor] = useState(primaryHex || "#0a0a0a");
  const [secondaryColor, setSecondaryColor] = useState(
    secondaryHex || "#f5f5f5",
  );
  const [radiusValue, setRadiusValue] = useState(String(borderRadius));
  const [widthValue, setWidthValue] = useState<PageWidthValue>(
    WIDTH_MODES.includes(pageWidth as PageWidthValue)
      ? (pageWidth as PageWidthValue)
      : "constrained",
  );
  const [emailVariantValue, setEmailVariantValue] = useState(
    emailLogoVariant === "dark" && hasLogoDark ? "dark" : "primary",
  );

  const previewPrimary = normalizeHex(primaryColor);
  const previewSecondary = /^#[0-9a-fA-F]{6}$/.test(secondaryColor)
    ? secondaryColor
    : "#f5f5f5";
  const previewRadius = Math.min(
    16,
    Math.max(0, Number.parseInt(radiusValue, 10) || 0),
  );
  const isDarkPreview = previewMode === "dark";
  const effectivePrimary = isDarkPreview
    ? accentForDarkBackground(previewPrimary)
    : previewPrimary;
  const radiusVars = {
    "--radius": `${previewRadius}px`,
    "--radius-sm": `${Math.max(0, previewRadius - 4)}px`,
    "--radius-md": `${Math.max(0, previewRadius - 2)}px`,
    "--radius-lg": `${previewRadius}px`,
    "--radius-xl": `${previewRadius + 4}px`,
    "--radius-header": `${Math.min(22, previewRadius + 8)}px`,
  };
  const previewStyle = {
    ...radiusVars,
    "--primary": effectivePrimary,
    "--primary-foreground": foregroundFor(effectivePrimary),
    "--primary-text": textColorForTint(
      effectivePrimary,
      isDarkPreview ? "#18181b" : "#ffffff",
    ),
    ...(isDarkPreview
      ? {}
      : {
          "--ring": previewPrimary,
          "--secondary": previewSecondary,
          "--secondary-foreground": foregroundFor(previewSecondary),
        }),
  } as CSSProperties;

  return (
    <form id="appearance-form" action={action} className="flex flex-col gap-6">
      <input
        id="removeLogoInput"
        name="removeLogo"
        type="hidden"
        value="false"
      />
      <input
        id="removeLogoDarkInput"
        name="removeLogoDark"
        type="hidden"
        value="false"
      />
      <input
        id="resetAppearanceInput"
        name="resetToDefaults"
        type="hidden"
        value="false"
      />

      <PageHeader
        icon={Palette}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            <ConfirmDialog
              title={translate("resetTitle")}
              description={translate("resetDescription")}
              confirmLabel={translate("resetConfirm")}
              formId="appearance-form"
              onConfirm={() => {
                const input = document.getElementById(
                  "resetAppearanceInput",
                ) as HTMLInputElement | null;
                if (input) input.value = "true";
              }}
            >
              <Button type="button" variant="outline" size="sm">
                <RotateCcw aria-hidden="true" className="size-4" />
                {translate("resetConfirm")}
              </Button>
            </ConfirmDialog>
            <SubmitButton
              type="submit"
              size="sm"
              pending={isPending}
              icon={<Save aria-hidden="true" className="size-4" />}
            >
              {isPending ? translate("saving") : translate("save")}
            </SubmitButton>
          </>
        }
      />

      {state && !state.ok ? (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive-text rounded-lg border p-3 text-sm"
        >
          {state.message}
        </p>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <SettingsSection
            icon={Palette}
            title={translate("brandingTitle")}
            description={translate("brandingDescription")}
          >
            <div className="flex flex-col gap-6">
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="grid gap-3">
                  <FormField
                    label={translate("logo.label")}
                    htmlFor="logoFile"
                    helpText={translate("logo.hint")}
                  >
                    <Input
                      id="logoFile"
                      name="logoFile"
                      type="file"
                      accept="image/*"
                      className="cursor-pointer"
                    />
                  </FormField>
                  {hasLogo ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <img
                        src={`/api/brand/logo?v=${logoKey}`}
                        alt={translate("logo.currentAlt")}
                        width={48}
                        height={48}
                        className="border-border/60 h-10 w-auto rounded-md border object-contain"
                      />
                      <ConfirmDialog
                        title={translate("logo.removeTitle")}
                        description={translate("logo.removeDescription")}
                        confirmLabel={translate("logo.confirmRemove")}
                        formId="appearance-form"
                        onConfirm={() => {
                          const input = document.getElementById(
                            "removeLogoInput",
                          ) as HTMLInputElement | null;
                          if (input) input.value = "true";
                        }}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive-text w-fit"
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                          {translate("logo.remove")}
                        </Button>
                      </ConfirmDialog>
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-xs">
                      {translate("logo.none")}
                    </p>
                  )}
                </div>

                <div className="grid gap-3">
                  <FormField
                    label={translate("logoDark.label")}
                    htmlFor="logoDarkFile"
                    helpText={translate("logoDark.hint")}
                  >
                    <Input
                      id="logoDarkFile"
                      name="logoDarkFile"
                      type="file"
                      accept="image/*"
                      className="cursor-pointer"
                    />
                  </FormField>
                  {hasLogoDark ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="border-border inline-flex w-fit rounded-lg border bg-black/90 p-1.5">
                        <img
                          src={`/api/brand/logo?variant=dark&v=${logoDarkKey}`}
                          alt={translate("logoDark.currentAlt")}
                          width={48}
                          height={48}
                          className="h-10 w-auto object-contain"
                        />
                      </span>
                      <ConfirmDialog
                        title={translate("logoDark.removeTitle")}
                        description={translate("logoDark.removeDescription")}
                        confirmLabel={translate("logoDark.confirmRemove")}
                        formId="appearance-form"
                        onConfirm={() => {
                          const input = document.getElementById(
                            "removeLogoDarkInput",
                          ) as HTMLInputElement | null;
                          if (input) input.value = "true";
                        }}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive-text w-fit"
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                          {translate("logoDark.remove")}
                        </Button>
                      </ConfirmDialog>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="border-border/60 grid gap-6 border-t pt-6 lg:grid-cols-2">
                <ColorField
                  label={translate("colors.primaryLabel")}
                  description={translate("colors.primaryHint")}
                  value={primaryColor}
                  onChange={setPrimaryColor}
                  defaultHex="#0a0a0a"
                  name="primaryHex"
                />
                <ColorField
                  label={translate("colors.secondaryLabel")}
                  description={translate("colors.secondaryHint")}
                  value={secondaryColor}
                  onChange={setSecondaryColor}
                  defaultHex="#f5f5f5"
                  name="secondaryHex"
                />
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            icon={Monitor}
            title={translate("layout.title")}
            description={translate("layout.hint")}
          >
            <div className="flex flex-col gap-6">
              <div className="grid gap-6 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <FormField
                  label={translate("layout.radius")}
                  htmlFor="borderRadius"
                  helpText={translate("layout.radiusHint")}
                >
                  <Input
                    id="borderRadius"
                    name="borderRadius"
                    type="number"
                    min={0}
                    max={16}
                    value={radiusValue}
                    onChange={(event) => setRadiusValue(event.target.value)}
                    className="w-32"
                  />
                </FormField>
                <div className="grid gap-2">
                  <span className="font-subtext text-muted-foreground tracking-label text-xs font-bold uppercase">
                    {translate("layout.width")}
                  </span>
                  <p className="text-muted-foreground text-xs">
                    {translate("layout.widthHint")}
                  </p>
                  <fieldset className="grid gap-3 sm:grid-cols-3">
                    <legend className="sr-only">
                      {translate("layout.width")}
                    </legend>
                    {WIDTH_MODES.map((mode) => {
                      const selected = widthValue === mode;
                      return (
                        <label
                          key={mode}
                          className={cn(
                            "focus-within:ring-ring/50 relative flex cursor-pointer flex-col gap-1 rounded-xl border p-3 transition-colors focus-within:ring-2",
                            selected
                              ? "border-primary bg-primary/5"
                              : "border-border/60 hover:bg-muted/30",
                          )}
                        >
                          <input
                            type="radio"
                            name="pageWidth"
                            value={mode}
                            checked={selected}
                            onChange={() => setWidthValue(mode)}
                            className="sr-only"
                          />
                          <span className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "text-sm font-medium",
                                selected && "text-primary-text",
                              )}
                            >
                              {mode === "constrained"
                                ? translate("layout.constrained")
                                : mode === "wide"
                                  ? translate("layout.wide")
                                  : translate("layout.full")}
                            </span>
                            {selected ? (
                              <Badge
                                variant="secondary"
                                className="gap-1 text-xs"
                              >
                                <CheckCircle2
                                  aria-hidden="true"
                                  className="size-3"
                                />
                                {translate("layout.selected")}
                              </Badge>
                            ) : null}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {mode === "constrained"
                              ? translate("layout.constrainedHint")
                              : mode === "wide"
                                ? translate("layout.wideHint")
                                : translate("layout.fullHint")}
                          </span>
                        </label>
                      );
                    })}
                  </fieldset>
                </div>
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            icon={Mail}
            title={translate("emailLogo.label")}
            description={translate("emailLogo.hint")}
          >
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only">
                {translate("emailLogo.label")}
              </legend>
              {(["primary", "dark"] as const).map((variant) => {
                const disabled = variant === "dark" && !hasLogoDark;
                const selected = emailVariantValue === variant;
                return (
                  <label
                    key={variant}
                    className={cn(
                      "focus-within:ring-ring/50 flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm focus-within:ring-2",
                      disabled && "cursor-not-allowed opacity-60",
                      selected
                        ? "border-primary bg-primary/5"
                        : "border-border/60 hover:bg-muted/30",
                    )}
                  >
                    <input
                      type="radio"
                      name="emailLogoVariant"
                      value={variant}
                      checked={selected}
                      disabled={disabled}
                      onChange={() => setEmailVariantValue(variant)}
                      className="sr-only"
                    />
                    <Mail
                      aria-hidden="true"
                      className="text-muted-foreground size-4 shrink-0"
                    />
                    <span
                      className={cn(
                        "font-medium",
                        selected && "text-primary-text",
                      )}
                    >
                      {variant === "primary"
                        ? translate("emailLogo.primary")
                        : translate("emailLogo.dark")}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          </SettingsSection>

          <SettingsSection
            icon={CalendarDays}
            title={translate("booking.title")}
            description={translate("booking.sectionDescription")}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={translate("booking.headline")}
                htmlFor="bookingHeadline"
                helpText={translate("booking.headlineHint")}
              >
                <Input
                  id="bookingHeadline"
                  name="bookingHeadline"
                  maxLength={120}
                  defaultValue={bookingHeadline}
                />
              </FormField>
              <FormField
                label={translate("booking.description")}
                htmlFor="bookingDescription"
                helpText={translate("booking.descriptionHint")}
              >
                <Textarea
                  id="bookingDescription"
                  name="bookingDescription"
                  rows={2}
                  maxLength={300}
                  defaultValue={bookingDescription}
                />
              </FormField>
            </div>
          </SettingsSection>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <SectionCard
            title={translate("previewTitle")}
            description={translate("previewDescription")}
            actions={
              <div
                role="group"
                aria-label={translate("previewTitle")}
                className="flex items-center rounded-md border p-0.5"
              >
                {(["light", "dark"] as const).map((mode) => (
                  <Button
                    key={mode}
                    type="button"
                    size="sm"
                    variant={previewMode === mode ? "secondary" : "ghost"}
                    aria-pressed={previewMode === mode}
                    onClick={() => setPreviewMode(mode)}
                    className={cn(
                      "h-7 px-2 text-xs",
                      previewMode !== mode && "text-muted-foreground",
                    )}
                  >
                    {mode === "light"
                      ? translateCommon("light")
                      : translateCommon("dark")}
                  </Button>
                ))}
              </div>
            }
          >
            <div
              style={previewStyle}
              className={cn(
                "border-border/60 bg-background flex flex-col gap-4 rounded-xl border p-4",
                isDarkPreview && "dark",
              )}
            >
              <div className="bg-card flex flex-col gap-3 rounded-lg border p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="bg-primary text-primary-foreground grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold">
                    {organizationName.charAt(0).toUpperCase() || "D"}
                  </span>
                  <p className="min-w-0 truncate text-sm font-semibold">
                    {organizationName}
                  </p>
                </div>
                <p className="text-muted-foreground text-xs">
                  {translate("previewWelcome")}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-xs font-semibold">
                    {translate("previewPrimaryButton")}
                  </span>
                  <span className="bg-secondary text-secondary-foreground rounded-md px-3 py-1.5 text-xs font-semibold">
                    {translate("previewSecondaryButton")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="bg-success/10 text-success-text inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold">
                    {translate("preview.active")}
                  </span>
                  <span className="bg-info/10 text-info-text inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold">
                    {translate("preview.trial")}
                  </span>
                  <span className="bg-warning/10 text-warning-text inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold">
                    {translate("preview.paused")}
                  </span>
                  <Badge variant="secondary" className="text-xs">
                    {translate("preview.metadata")}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="border-border inline-flex items-center rounded-full border bg-[var(--rag-green)]/10 px-2 py-0.5 text-xs font-semibold text-[var(--rag-green-text)] tabular-nums">
                    92%
                  </span>
                  <span className="border-border inline-flex items-center rounded-full border bg-[var(--rag-amber)]/10 px-2 py-0.5 text-xs font-semibold text-[var(--rag-amber-text)] tabular-nums">
                    74%
                  </span>
                  <span className="border-border inline-flex items-center rounded-full border bg-[var(--rag-red)]/10 px-2 py-0.5 text-xs font-semibold text-[var(--rag-red-text)] tabular-nums">
                    42%
                  </span>
                </div>
                <div
                  className={cn(
                    "text-muted-foreground mx-auto rounded-md border border-dashed p-2 text-center text-[11px]",
                    PREVIEW_WIDTH_CLASS[widthValue],
                  )}
                >
                  {widthValue === "constrained"
                    ? translate("layout.constrained")
                    : widthValue === "wide"
                      ? translate("layout.wide")
                      : translate("layout.full")}
                </div>
              </div>
              <p className="text-muted-foreground text-xs">
                {translate("previewHint")}
              </p>
            </div>
          </SectionCard>

          <SectionCard
            title={translate("widthRulesTitle")}
            description={translate("widthRulesDescription")}
          >
            <div className="flex flex-col gap-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span>{translate("widthRules.full")}</span>
                <Badge variant="secondary" className="text-xs">
                  {translate("widthRules.fullValue")}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>{translate("widthRules.wide")}</span>
                <Badge variant="secondary" className="text-xs">
                  {translate("widthRules.wideValue")}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>{translate("widthRules.setting")}</span>
                <Badge variant="outline" className="text-xs">
                  {translate("widthRules.settingValue")}
                </Badge>
              </div>
              <div className="border-border/60 border-t pt-3">
                <Button asChild size="sm" variant="outline">
                  <UiLink href="/style-guide" variant="unstyled">
                    <Palette aria-hidden="true" className="size-4" />
                    {translate("openStyleGuide")}
                  </UiLink>
                </Button>
              </div>
            </div>
          </SectionCard>
        </aside>
      </div>
    </form>
  );
}
