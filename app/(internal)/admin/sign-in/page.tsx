import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { Gauge, ShieldCheck } from "lucide-react";

import { requirePermission } from "@/lib/auth";
import { env } from "@/lib/env";
import { PERMISSIONS } from "@/lib/permissions";
import { listRoles } from "@/lib/db/roles";
import { getOperationsSettings, getSsoSettings } from "@/lib/settings";

import { SignInSecurityForm } from "../sign-in-security-form";
import { SsoForm } from "../sso-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.signIn");
  return { title: translate("metaTitle") };
}

export default async function AdminSignInPage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.signIn");
  const operations = await getOperationsSettings();
  const sso = await getSsoSettings();
  const roles = await listRoles();
  const callbackUrls = {
    entra: `${env.APP_URL}/api/auth/callback/microsoft-entra-id`,
    google: `${env.APP_URL}/api/auth/callback/google`,
    oidc: `${env.APP_URL}/api/auth/callback/oidc`,
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={ShieldCheck}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <SettingsSection
          icon={ShieldCheck}
          title={translate("ssoTitle")}
          description={translate("ssoDescription")}
        >
          <SsoForm
            entraIdEnabled={sso.entraIdEnabled}
            entraIdClientId={sso.entraIdClientId}
            entraIdSecretConfigured={sso.entraIdSecretConfigured}
            googleEnabled={sso.googleEnabled}
            googleClientId={sso.googleClientId}
            googleSecretConfigured={sso.googleSecretConfigured}
            oidcEnabled={sso.oidcEnabled}
            oidcName={sso.oidcName}
            oidcIssuer={sso.oidcIssuer}
            oidcClientId={sso.oidcClientId}
            oidcSecretConfigured={sso.oidcSecretConfigured}
            autoProvisionRoleId={sso.autoProvisionRoleId}
            roles={roles.map((role) => ({ id: role.id, name: role.name }))}
            allowedDomain={sso.allowedDomain}
            disableLocalAuth={sso.disableLocalAuth}
            callbackUrls={callbackUrls}
          />
        </SettingsSection>

        <SettingsSection
          icon={Gauge}
          title={translate("sessionsTitle")}
          description={translate("sessionsDescription")}
        >
          <SignInSecurityForm
            loginRateLimitPerMin={operations.loginRateLimitPerMin}
            sessionTimeoutMinutes={operations.sessionTimeoutMinutes}
            passwordResetPerMin={operations.passwordResetPerMin}
            breakGlassPerMin={operations.breakGlassPerMin}
          />
        </SettingsSection>
      </div>
    </div>
  );
}
