"use client";

import {
  type ComponentProps,
  type ReactNode,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Cloud, KeyRound, Save, ShieldCheck } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/ui/badge";
import { CopyLink } from "@/components/copy-link";
import { InfoCallout } from "@/components/info-callout";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  generateBreakGlassUrlAction,
  saveSsoSettings,
  type BreakGlassUrlState,
} from "./actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { cn } from "@/lib/utils";

import type { SsoCallbackUrls } from "@/lib/sso-callback-urls";

type RoleOption = { id: string; name: string };
type ProviderKey = "entra" | "google" | "oidc";

export type SsoFormProps = {
  entraIdEnabled: boolean;
  entraIdClientId: string;
  entraIdSecretConfigured: boolean;
  googleEnabled: boolean;
  googleClientId: string;
  googleSecretConfigured: boolean;
  oidcEnabled: boolean;
  oidcName: string;
  oidcIssuer: string;
  oidcClientId: string;
  oidcSecretConfigured: boolean;
  autoProvisionRoleId: string;
  roles: RoleOption[];
  allowedDomain: string;
  disableLocalAuth: boolean;
  callbackUrls: SsoCallbackUrls;
  breakGlassStatus: {
    active: boolean;
    createdAt: string | null;
    createdAtLabel: string | null;
    expiresAt: string | null;
    expiresAtLabel: string | null;
  };
};

function SecretInput({
  configured,
  ...props
}: { configured: boolean } & ComponentProps<typeof Input>) {
  const translate = useTranslations("Admin.signIn.form");
  return (
    <Input
      {...props}
      type="password"
      autoComplete="off"
      placeholder={configured ? translate("storedPlaceholder") : ""}
    />
  );
}

function ProviderFields({
  title,
  description,
  enabled,
  enabledName,
  clientId,
  clientName,
  secretName,
  secretConfigured,
  callbackUrl,
  learnerCallbackUrl,
  onEnabledChange,
  children,
}: {
  title: string;
  description: string;
  enabled: boolean;
  enabledName: string;
  clientId: string;
  clientName: string;
  secretName: string;
  secretConfigured: boolean;
  callbackUrl: string;
  learnerCallbackUrl: string;
  onEnabledChange: (enabled: boolean) => void;
  children?: ReactNode;
}) {
  const translate = useTranslations("Admin.signIn.form");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{title}</h3>
            <Badge
              className={
                enabled
                  ? "bg-success/10 text-success-text"
                  : "bg-muted text-muted-foreground"
              }
            >
              {enabled ? translate("on") : translate("off")}
            </Badge>
          </div>
          <p className="text-muted-foreground text-xs">{description}</p>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id={enabledName}
            name={enabledName}
            checked={enabled}
            onCheckedChange={(checked) => onEnabledChange(checked === true)}
          />
          <Label htmlFor={enabledName} className="font-medium">
            {translate("enable", { provider: title })}
          </Label>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={translate("clientId")} htmlFor={clientName}>
          <Input
            id={clientName}
            name={clientName}
            defaultValue={clientId}
            className="w-full"
          />
        </FormField>
        <FormField label={translate("clientSecret")} htmlFor={secretName}>
          {(controlProps) => (
            <SecretInput
              {...controlProps}
              name={secretName}
              configured={secretConfigured}
            />
          )}
        </FormField>
      </div>
      {children ? (
        <div className="grid gap-3 sm:grid-cols-2">{children}</div>
      ) : null}
      <div className="grid gap-1.5">
        <p className="text-sm font-medium">{translate("callbackLabel")}</p>
        <CopyLink
          value={callbackUrl}
          ariaLabel={`${title} ${translate("callbackLabel")}`}
        />
        <p className="text-muted-foreground text-xs">
          {translate("callbackHint")}
        </p>
      </div>
      <div className="grid gap-1.5">
        <p className="text-sm font-medium">
          {translate("learnerCallbackLabel")}
        </p>
        <CopyLink
          value={learnerCallbackUrl}
          ariaLabel={`${title} ${translate("learnerCallbackLabel")}`}
        />
        <p className="text-muted-foreground text-xs">
          {translate("learnerCallbackHint")}
        </p>
      </div>
    </div>
  );
}

const BREAK_GLASS_INITIAL: BreakGlassUrlState = undefined;

function initialProvider(props: SsoFormProps): ProviderKey {
  return props.entraIdEnabled
    ? "entra"
    : props.googleEnabled
      ? "google"
      : props.oidcEnabled
        ? "oidc"
        : "entra";
}

export function SsoForm(props: SsoFormProps) {
  const [selectedProvider, setSelectedProvider] = useState<ProviderKey>(() =>
    initialProvider(props),
  );
  const persistedFingerprint = JSON.stringify([
    props.entraIdEnabled,
    props.entraIdClientId,
    props.entraIdSecretConfigured,
    props.googleEnabled,
    props.googleClientId,
    props.googleSecretConfigured,
    props.oidcEnabled,
    props.oidcName,
    props.oidcIssuer,
    props.oidcClientId,
    props.oidcSecretConfigured,
    props.autoProvisionRoleId,
    props.allowedDomain,
    props.disableLocalAuth,
  ]);
  const [breakGlassState, breakGlassAction, breakGlassPending] = useActionState(
    generateBreakGlassUrlAction,
    BREAK_GLASS_INITIAL,
  );
  useActionFeedback(breakGlassState);
  const breakGlassStateRef = useRef(breakGlassState);
  useEffect(() => {
    breakGlassStateRef.current = breakGlassState;
  }, [breakGlassState]);
  const [dismissedBreakGlassAt, setDismissedBreakGlassAt] = useState<
    string | null
  >(null);
  useEffect(() => {
    const state = breakGlassStateRef.current;
    if (!state?.ok) return;
    const matchesServer =
      props.breakGlassStatus.active &&
      !props.breakGlassStatus.expiresAt &&
      props.breakGlassStatus.createdAt === state.createdAt;
    setDismissedBreakGlassAt(matchesServer ? null : state.createdAt);
  }, [props.breakGlassStatus]);
  const visibleBreakGlassState =
    breakGlassState?.ok === true &&
    breakGlassState.createdAt !== dismissedBreakGlassAt
      ? breakGlassState
      : undefined;
  return (
    <SsoFormInner
      key={persistedFingerprint}
      {...props}
      selectedProvider={selectedProvider}
      onSelectProvider={setSelectedProvider}
      breakGlassState={visibleBreakGlassState}
      breakGlassAction={breakGlassAction}
      breakGlassPending={breakGlassPending}
    />
  );
}

function SsoFormInner({
  selectedProvider,
  onSelectProvider,
  breakGlassState,
  breakGlassAction,
  breakGlassPending,
  breakGlassStatus,
  ...props
}: SsoFormProps & {
  selectedProvider: ProviderKey;
  onSelectProvider: (provider: ProviderKey) => void;
  breakGlassState: BreakGlassUrlState;
  breakGlassAction: (formData: FormData) => void;
  breakGlassPending: boolean;
}) {
  const translate = useTranslations("Admin.signIn.form");
  const [state, action, isPending] = useActionState(saveSsoSettings, undefined);
  useActionFeedback(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state?.ok) return;
    const form = formRef.current;
    if (!form) return;
    for (const secretName of [
      "entraIdClientSecret",
      "googleClientSecret",
      "oidcClientSecret",
    ]) {
      const input = form.elements.namedItem(secretName);
      if (input instanceof HTMLInputElement) input.value = "";
    }
  }, [state]);
  const [enabled, setEnabled] = useState<Record<ProviderKey, boolean>>({
    entra: props.entraIdEnabled,
    google: props.googleEnabled,
    oidc: props.oidcEnabled,
  });

  const breakGlassActive =
    breakGlassState?.ok === true || breakGlassStatus.active;
  const breakGlassCreatedLabel =
    breakGlassState?.ok === true
      ? breakGlassState.createdAtLabel
      : breakGlassStatus.createdAtLabel;
  const breakGlassLegacyExpiryLabel =
    breakGlassState?.ok === true ? null : breakGlassStatus.expiresAtLabel;

  const providerOptions: {
    value: ProviderKey;
    title: string;
    description: string;
    icon: typeof ShieldCheck;
  }[] = [
    {
      value: "entra",
      title: translate("titles.entra"),
      description: translate("providers.entra"),
      icon: ShieldCheck,
    },
    {
      value: "google",
      title: translate("titles.google"),
      description: translate("providers.google"),
      icon: Cloud,
    },
    {
      value: "oidc",
      title: translate("titles.oidc"),
      description: translate("providers.oidc"),
      icon: KeyRound,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <ActionForm ref={formRef} action={action} className="flex flex-col gap-6">
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium">
            {translate("providerLegend")}
          </legend>
          <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {providerOptions.map((option) => {
              const selected = selectedProvider === option.value;
              const isEnabled = enabled[option.value];
              const Icon = option.icon;
              const descriptionId = `sso-provider-${option.value}-description`;
              return (
                <label
                  key={option.value}
                  className={cn(
                    "flex cursor-pointer flex-col gap-2 rounded-xl border p-4 transition-colors",
                    selected
                      ? "border-primary bg-primary/5"
                      : "border-border/60 hover:bg-muted/40",
                  )}
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                      <input
                        type="radio"
                        name="ssoProviderView"
                        value={option.value}
                        checked={selected}
                        aria-label={`${option.title} — ${isEnabled ? translate("on") : translate("off")}`}
                        aria-describedby={descriptionId}
                        onChange={() => onSelectProvider(option.value)}
                        className="accent-primary size-4 shrink-0"
                      />
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-words">
                        {option.title}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <Badge
                        className={
                          isEnabled
                            ? "bg-success/10 text-success-text"
                            : "bg-muted text-muted-foreground"
                        }
                      >
                        {isEnabled ? translate("on") : translate("off")}
                      </Badge>
                      {selected ? (
                        <CheckCircle2
                          className="text-primary-text size-4"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                  </span>
                  <span
                    id={descriptionId}
                    className="text-muted-foreground text-xs"
                  >
                    {option.description}
                  </span>
                </label>
              );
            })}
          </div>
          <p className="text-muted-foreground text-xs">
            {translate("providerHint")}
          </p>
        </fieldset>

        <div className="grid gap-4">
          <div
            hidden={selectedProvider !== "entra"}
            className="border-border/60 rounded-xl border p-4"
          >
            <ProviderFields
              key={`entra-${props.entraIdEnabled}-${props.entraIdClientId}-${props.entraIdSecretConfigured}`}
              title={translate("titles.entra")}
              description={translate("providers.entra")}
              enabled={enabled.entra}
              onEnabledChange={(next) =>
                setEnabled((current) => ({ ...current, entra: next }))
              }
              enabledName="entraIdEnabled"
              clientId={props.entraIdClientId}
              clientName="entraIdClientId"
              secretName="entraIdClientSecret"
              secretConfigured={props.entraIdSecretConfigured}
              callbackUrl={props.callbackUrls.entra.staff}
              learnerCallbackUrl={props.callbackUrls.entra.learner}
            />
          </div>

          <div
            hidden={selectedProvider !== "google"}
            className="border-border/60 rounded-xl border p-4"
          >
            <ProviderFields
              key={`google-${props.googleEnabled}-${props.googleClientId}-${props.googleSecretConfigured}`}
              title={translate("titles.google")}
              description={translate("providers.google")}
              enabled={enabled.google}
              onEnabledChange={(next) =>
                setEnabled((current) => ({ ...current, google: next }))
              }
              enabledName="googleEnabled"
              clientId={props.googleClientId}
              clientName="googleClientId"
              secretName="googleClientSecret"
              secretConfigured={props.googleSecretConfigured}
              callbackUrl={props.callbackUrls.google.staff}
              learnerCallbackUrl={props.callbackUrls.google.learner}
            />
          </div>

          <div
            hidden={selectedProvider !== "oidc"}
            className="border-border/60 rounded-xl border p-4"
          >
            <ProviderFields
              key={`oidc-${props.oidcEnabled}-${props.oidcClientId}-${props.oidcSecretConfigured}-${props.oidcIssuer}-${props.oidcName}`}
              title={translate("titles.oidc")}
              description={translate("providers.oidc")}
              enabled={enabled.oidc}
              onEnabledChange={(next) =>
                setEnabled((current) => ({ ...current, oidc: next }))
              }
              enabledName="oidcEnabled"
              clientId={props.oidcClientId}
              clientName="oidcClientId"
              secretName="oidcClientSecret"
              secretConfigured={props.oidcSecretConfigured}
              callbackUrl={props.callbackUrls.oidc.staff}
              learnerCallbackUrl={props.callbackUrls.oidc.learner}
            >
              <FormField label={translate("displayName")} htmlFor="oidcName">
                <Input
                  id="oidcName"
                  name="oidcName"
                  defaultValue={props.oidcName}
                  placeholder={translate("displayNamePlaceholder")}
                  className="w-full"
                />
              </FormField>
              <FormField label={translate("issuerUrl")} htmlFor="oidcIssuer">
                <Input
                  id="oidcIssuer"
                  name="oidcIssuer"
                  defaultValue={props.oidcIssuer}
                  placeholder={translate("issuerPlaceholder")}
                  className="w-full"
                />
              </FormField>
            </ProviderFields>
          </div>
        </div>

        <div className="border-border/60 flex flex-col gap-4 rounded-xl border p-4">
          <div>
            <h3 className="text-sm font-semibold">
              {translate("provisioningTitle")}
            </h3>
            <p className="text-muted-foreground text-xs">
              {translate("provisioningDescription")}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={translate("autoProvisionRole")}
              htmlFor="autoProvisionRoleId"
              helpText={translate("autoProvisionHint")}
            >
              <select
                id="autoProvisionRoleId"
                name="autoProvisionRoleId"
                defaultValue={props.autoProvisionRoleId}
                className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm shadow-xs"
              >
                <option value="">{translate("noProvisioning")}</option>
                {props.roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label={translate("allowedDomain")}
              htmlFor="allowedDomain"
              helpText={translate("allowedDomainHint")}
            >
              <Input
                id="allowedDomain"
                name="allowedDomain"
                defaultValue={props.allowedDomain}
                placeholder={translate("allowedDomainPlaceholder")}
                className="w-full"
              />
            </FormField>
          </div>

          <div className="flex items-start gap-2">
            <Checkbox
              id="disableLocalAuth"
              name="disableLocalAuth"
              defaultChecked={props.disableLocalAuth}
            />
            <div className="grid gap-1">
              <Label htmlFor="disableLocalAuth">
                {translate("disableLocalAuth")}
              </Label>
              <p className="text-muted-foreground text-xs">
                {translate("disableLocalAuthHint")}
              </p>
            </div>
          </div>

          <InfoCallout tone="neutral" title={translate("antiLockoutTitle")}>
            {translate("antiLockoutBody")}
          </InfoCallout>
        </div>

        {state?.ok === false ? (
          <p className="text-destructive-text text-sm" role="alert">
            {state.message}
          </p>
        ) : null}
        {state?.ok === true ? (
          <p className="text-success-text text-sm" role="status">
            {state.message}
          </p>
        ) : null}
        <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4">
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
      </ActionForm>

      <div className="border-destructive/25 bg-destructive/5 flex flex-col gap-4 rounded-xl border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="bg-destructive/10 text-destructive-text grid size-8 shrink-0 place-items-center rounded-lg">
              <KeyRound aria-hidden="true" className="size-4" />
            </span>
            <h3 className="text-sm font-semibold">
              {translate("breakGlassTitle")}
            </h3>
          </div>
          <Badge
            variant="outline"
            className="border-destructive/30 bg-destructive/10 text-destructive-text text-xs"
          >
            {translate("sensitive")}
          </Badge>
        </div>
        <InfoCallout tone="warning">{translate("breakGlassHint")}</InfoCallout>
        <p className="text-muted-foreground text-xs" role="status">
          {!breakGlassActive
            ? translate("breakGlassStatusNone")
            : breakGlassLegacyExpiryLabel
              ? translate("breakGlassStatusLegacy", {
                  date: breakGlassLegacyExpiryLabel,
                })
              : breakGlassCreatedLabel
                ? translate("breakGlassStatusActive", {
                    date: breakGlassCreatedLabel,
                  })
                : translate("breakGlassStatusActiveNoDate")}
        </p>
        <ActionForm
          action={breakGlassAction}
          className="flex items-center gap-3"
        >
          <SubmitButton
            type="submit"
            variant="outline"
            size="sm"
            pending={breakGlassPending}
            disabled={breakGlassPending}
            icon={<KeyRound aria-hidden="true" className="size-4" />}
          >
            {breakGlassPending
              ? translate("generating")
              : breakGlassActive
                ? translate("regenerate")
                : translate("generate")}
          </SubmitButton>
        </ActionForm>
        {breakGlassState?.ok ? (
          <CopyLink
            value={breakGlassState.url}
            ariaLabel={translate("breakGlassTitle")}
          />
        ) : null}
      </div>
    </div>
  );
}
