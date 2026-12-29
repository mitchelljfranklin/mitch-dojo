import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { Gauge, ShieldCheck } from "lucide-react";

import { requirePermission } from "@/lib/auth";
import { env } from "@/lib/env";
import { PERMISSIONS } from "@/lib/permissions";
import { listRoles } from "@/lib/db/roles";
import {
  getBreakGlassStatus,
  getOperationsSettings,
  getSsoSettings,
} from "@/lib/settings";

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
  const [operations, sso, roles, breakGlassStatus] = await Promise.all([
    getOperationsSettings(),
    getSsoSettings(),
    listRoles(),
    getBreakGlassStatus(),
  ]);
  const callbackUrls = {
    entra: `${env.APP_URL}/api/auth/callback/microsoft-entra-id`,
    google: `${env.APP_URL}/api/auth/callback/google`,
    oidc: `${env.APP_URL}/api/auth/callback/oidc`,
  };
  const formatter = await getFormatter();
  const formatBreakGlassDate = (value: string | null): string | null => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : formatter.dateTime(date, { dateStyle: "medium", timeStyle: "short" });
  };
  const breakGlassStatusLabels = {
    active: breakGlassStatus.active,
    createdAt: breakGlassStatus.createdAt,
    createdAtLabel: formatBreakGlassDate(breakGlassStatus.createdAt),
    expiresAt: breakGlassStatus.expiresAt,
    expiresAtLabel: formatBreakGlassDate(breakGlassStatus.expiresAt),
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={ShieldCheck}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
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
              breakGlassStatus={breakGlassStatusLabels}
            />
          </SettingsSection>
        </div>

        <aside className="min-w-0">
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
        </aside>
      </div>
    </div>
  );
}
