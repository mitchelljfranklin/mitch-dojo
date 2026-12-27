"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";

import { saveEmailSettings, type SettingsActionState } from "./actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";

type EmailFormProps = {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  fromAddress: string;
  fromName: string;
  smtpPasswordConfigured: boolean;
  smtpAuthType: string;
  smtpOAuth2Provider: string;
  smtpOAuth2ClientId: string;
  smtpOAuth2Tenant: string;
  smtpOAuth2ClientSecretConfigured: boolean;
  smtpOAuth2RefreshTokenConfigured: boolean;
};

const initialState: SettingsActionState = undefined;

export function EmailForm(props: EmailFormProps) {
  const fingerprint = JSON.stringify(props);
  return <EmailFormInner key={fingerprint} {...props} />;
}

function EmailFormInner({
  smtpHost,
  smtpPort,
  smtpUser,
  fromAddress,
  fromName,
  smtpPasswordConfigured,
  smtpAuthType,
  smtpOAuth2Provider,
  smtpOAuth2ClientId,
  smtpOAuth2Tenant,
  smtpOAuth2ClientSecretConfigured,
  smtpOAuth2RefreshTokenConfigured,
}: EmailFormProps) {
  const translate = useTranslations("Admin.email.form");
  const [state, formAction, isPending] = useActionState(
    saveEmailSettings,
    initialState,
  );
  useActionFeedback(state);

  const [authType, setAuthType] = useState(smtpAuthType || "basic");
  const [oauth2Provider, setOauth2Provider] = useState(
    smtpOAuth2Provider || "google",
  );
  const isOauth2 = authType === "oauth2";
  const isMicrosoft = oauth2Provider === "microsoft";

  return (
    <form action={formAction} className="flex flex-col gap-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("host")} htmlFor="smtp-host">
          <Input id="smtp-host" name="smtpHost" defaultValue={smtpHost} />
        </FormField>
        <FormField label={translate("port")} htmlFor="smtp-port">
          <Input
            id="smtp-port"
            name="smtpPort"
            type="number"
            min={1}
            max={65535}
            defaultValue={smtpPort}
          />
        </FormField>
        <FormField
          label={translate("user")}
          htmlFor="smtp-user"
          helpText={translate("userHint")}
        >
          <Input id="smtp-user" name="smtpUser" defaultValue={smtpUser} />
        </FormField>

        <FormField label={translate("auth")} htmlFor="smtp-auth-type">
          <select
            id="smtp-auth-type"
            name="smtpAuthType"
            value={authType}
            onChange={(event) => setAuthType(event.target.value)}
            className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm shadow-xs"
          >
            <option value="basic">{translate("authBasic")}</option>
            <option value="oauth2">{translate("authOAuth2")}</option>
          </select>
        </FormField>

        {isOauth2 ? (
          <>
            <FormField
              label={translate("oauthProvider")}
              htmlFor="smtp-oauth2-provider"
            >
              <select
                id="smtp-oauth2-provider"
                name="smtpOAuth2Provider"
                value={oauth2Provider}
                onChange={(event) => setOauth2Provider(event.target.value)}
                className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm shadow-xs"
              >
                <option value="google">{translate("oauthGoogle")}</option>
                <option value="microsoft">{translate("oauthMicrosoft")}</option>
              </select>
            </FormField>
            <FormField
              label={translate("oauthClientId")}
              htmlFor="smtp-oauth2-client-id"
            >
              <Input
                id="smtp-oauth2-client-id"
                name="smtpOAuth2ClientId"
                defaultValue={smtpOAuth2ClientId}
                autoComplete="off"
              />
            </FormField>
            {isMicrosoft ? (
              <FormField
                label={translate("tenant")}
                htmlFor="smtp-oauth2-tenant"
                helpText={translate("tenantHint")}
              >
                <Input
                  id="smtp-oauth2-tenant"
                  name="smtpOAuth2Tenant"
                  defaultValue={smtpOAuth2Tenant}
                  placeholder={translate("tenantPlaceholder")}
                  autoComplete="off"
                />
              </FormField>
            ) : null}
            <FormField
              label={translate("clientSecret")}
              htmlFor="smtp-oauth2-client-secret"
            >
              <Input
                id="smtp-oauth2-client-secret"
                name="smtpOAuth2ClientSecret"
                type="password"
                autoComplete="off"
                placeholder={
                  smtpOAuth2ClientSecretConfigured
                    ? translate("clientSecretKeep")
                    : translate("clientSecretPlaceholder")
                }
              />
            </FormField>
            <FormField
              label={translate("refreshToken")}
              htmlFor="smtp-oauth2-refresh-token"
              helpText={`${
                isMicrosoft
                  ? translate("microsoftTokenHint")
                  : translate("googleTokenHint")
              } ${translate("tokenStored")}`}
            >
              <Input
                id="smtp-oauth2-refresh-token"
                name="smtpOAuth2RefreshToken"
                type="password"
                autoComplete="off"
                placeholder={
                  smtpOAuth2RefreshTokenConfigured
                    ? translate("refreshTokenKeep")
                    : translate("refreshTokenPlaceholder")
                }
              />
            </FormField>
          </>
        ) : (
          <>
            {/* Preserve the OAuth2 non-secret config when saving in basic mode
                so toggling back doesn't lose the client setup. */}
            <input
              type="hidden"
              name="smtpOAuth2Provider"
              value={oauth2Provider}
            />
            <input
              type="hidden"
              name="smtpOAuth2ClientId"
              value={smtpOAuth2ClientId}
            />
            <input
              type="hidden"
              name="smtpOAuth2Tenant"
              value={smtpOAuth2Tenant}
            />
            <FormField
              label={translate("password")}
              htmlFor="smtp-password"
              helpText={translate("passwordStored")}
            >
              <Input
                id="smtp-password"
                name="smtpPassword"
                type="password"
                autoComplete="off"
                placeholder={
                  smtpPasswordConfigured
                    ? translate("passwordKeep")
                    : translate("passwordPlaceholder")
                }
              />
            </FormField>
          </>
        )}
      </div>

      <div className="border-border/60 grid gap-4 border-t pt-6 sm:grid-cols-2">
        <FormField label={translate("fromAddress")} htmlFor="from-address">
          <Input
            id="from-address"
            name="fromAddress"
            type="email"
            defaultValue={fromAddress}
          />
        </FormField>
        <FormField label={translate("fromName")} htmlFor="from-name">
          <Input id="from-name" name="fromName" defaultValue={fromName} />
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
