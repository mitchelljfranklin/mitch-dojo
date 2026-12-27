"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { RotateCcw, Save, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { saveAppearanceSettings } from "./actions";

type AppearanceFormProps = {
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

function ColorField({
  label,
  description,
  hexValue,
  defaultHex,
  name,
}: {
  label: string;
  description: string;
  hexValue: string;
  defaultHex: string;
  name: string;
}) {
  const translate = useTranslations("Admin.appearance");
  const [color, setColor] = useState(hexValue || defaultHex);

  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="color"
          aria-label={label}
          value={color}
          onChange={(event) => setColor(event.target.value)}
          className="border-input bg-background h-9 w-14 cursor-pointer rounded-md border p-1"
        />
        <Input
          id={name}
          name={name}
          value={color}
          onChange={(event) => setColor(event.target.value)}
          aria-describedby={`${name}-hint`}
          className="w-32 font-mono"
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setColor(defaultHex)}
        >
          <RotateCcw aria-hidden="true" className="size-4" />
          {translate("colors.reset")}
        </Button>
      </div>
      <p id={`${name}-hint`} className="text-muted-foreground text-xs">
        {description}
      </p>
    </div>
  );
}

export function AppearanceForm(props: AppearanceFormProps) {
  const fingerprint = JSON.stringify(props);
  return <AppearanceFormInner key={fingerprint} {...props} />;
}

function AppearanceFormInner({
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
}: AppearanceFormProps) {
  const translate = useTranslations("Admin.appearance");
  const [state, action, isPending] = useActionState(
    saveAppearanceSettings,
    undefined,
  );

  useActionFeedback(state);

  return (
    <form id="appearance-form" action={action} className="flex flex-col gap-8">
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
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="logoFile">{translate("logo.label")}</Label>
          <Input
            id="logoFile"
            name="logoFile"
            type="file"
            accept="image/*"
            className="cursor-pointer"
          />
          {state && !state.ok ? (
            <p className="text-destructive-text text-xs" role="alert">
              {state.message}
            </p>
          ) : null}
          {hasLogo ? (
            <div className="flex flex-col gap-2">
              <img
                src={`/api/brand/logo?v=${logoKey}`}
                alt={translate("logo.currentAlt")}
                width={48}
                height={48}
                className="border-border/60 h-10 w-auto rounded-md border object-contain"
              />
              <p className="text-muted-foreground text-xs">
                {translate("logo.hint")}
              </p>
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

        <div className="grid gap-2">
          <Label htmlFor="logoDarkFile">{translate("logoDark.label")}</Label>
          <Input
            id="logoDarkFile"
            name="logoDarkFile"
            type="file"
            accept="image/*"
            className="cursor-pointer"
          />
          <p className="text-muted-foreground text-xs">
            {translate("logoDark.hint")}
          </p>
          {hasLogoDark ? (
            <div className="flex flex-col gap-2">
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

        <FormField
          label={translate("emailLogo.label")}
          htmlFor="emailLogoVariant"
          helpText={translate("emailLogo.hint")}
        >
          {(controlProps) => (
            <Select
              name="emailLogoVariant"
              defaultValue={emailLogoVariant}
              key={emailLogoVariant}
            >
              <SelectTrigger {...controlProps} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="primary">
                  {translate("emailLogo.primary")}
                </SelectItem>
                <SelectItem value="dark" disabled={!hasLogoDark}>
                  {translate("emailLogo.dark")}
                </SelectItem>
              </SelectContent>
            </Select>
          )}
        </FormField>
      </div>

      <div className="border-border/60 grid gap-6 border-t pt-6 lg:grid-cols-2">
        <ColorField
          label={translate("colors.primaryLabel")}
          description={translate("colors.primaryHint")}
          hexValue={primaryHex}
          defaultHex="#0a0a0a"
          name="primaryHex"
        />

        <ColorField
          label={translate("colors.secondaryLabel")}
          description={translate("colors.secondaryHint")}
          hexValue={secondaryHex}
          defaultHex="#f5f5f5"
          name="secondaryHex"
        />
      </div>

      <div className="border-border/60 grid gap-4 border-t pt-6">
        <div>
          <h3 className="text-sm font-medium">{translate("layout.title")}</h3>
          <p className="text-muted-foreground text-xs">
            {translate("layout.hint")}
          </p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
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
              key={borderRadius}
              defaultValue={borderRadius}
              className="w-32"
            />
          </FormField>
          <FormField
            label={translate("layout.width")}
            htmlFor="pageWidth"
            helpText={translate("layout.widthHint")}
          >
            {(controlProps) => (
              <Select name="pageWidth" defaultValue={pageWidth} key={pageWidth}>
                <SelectTrigger {...controlProps} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="constrained">
                    {translate("layout.constrained")}
                  </SelectItem>
                  <SelectItem value="wide">
                    {translate("layout.wide")}
                  </SelectItem>
                  <SelectItem value="full">
                    {translate("layout.full")}
                  </SelectItem>
                </SelectContent>
              </Select>
            )}
          </FormField>
        </div>
      </div>

      <div className="border-border/60 grid gap-4 border-t pt-6 sm:grid-cols-2">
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

      <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4">
        <Button type="submit" disabled={isPending} size="sm">
          <Save aria-hidden="true" className="size-4" />
          {isPending ? translate("saving") : translate("save")}
        </Button>
      </div>
    </form>
  );
}
