import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { InfoCallout } from "@/components/info-callout";
import { MailOpen } from "lucide-react";

import { requirePermission } from "@/lib/auth";
import { isLoopbackUrl, env } from "@/lib/env";
import { PERMISSIONS } from "@/lib/permissions";
import { getEmailSettings } from "@/lib/settings";

import { EmailForm } from "../email-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.email");
  return { title: translate("metaTitle") };
}

export default async function AdminEmailPage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.email");
  const email = await getEmailSettings();
  // Emails embed absolute links (logo, portal links, resets) built from
  // APP_URL — a loopback APP_URL breaks them for every real recipient, so
  // warn loudly the moment SMTP is configured against one.
  const loopbackWarning =
    email.smtpHost.length > 0 && isLoopbackUrl(env.APP_URL)
      ? translate("loopbackWarning", { appUrl: env.APP_URL })
      : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={MailOpen}
        title={translate("title")}
        description={translate("subtitle")}
      />

      {loopbackWarning ? (
        <InfoCallout tone="warning" title={translate("loopbackTitle")}>
          {loopbackWarning}
        </InfoCallout>
      ) : null}

      <SettingsSection
        icon={MailOpen}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <EmailForm
          smtpHost={email.smtpHost}
          smtpPort={email.smtpPort}
          smtpUser={email.smtpUser}
          fromAddress={email.fromAddress}
          fromName={email.fromName}
          smtpPasswordConfigured={email.smtpPasswordConfigured}
          smtpAuthType={email.smtpAuthType}
          smtpOAuth2Provider={email.smtpOAuth2Provider}
          smtpOAuth2ClientId={email.smtpOAuth2ClientId}
          smtpOAuth2Tenant={email.smtpOAuth2Tenant}
          smtpOAuth2ClientSecretConfigured={
            email.smtpOAuth2ClientSecretConfigured
          }
          smtpOAuth2RefreshTokenConfigured={
            email.smtpOAuth2RefreshTokenConfigured
          }
        />
      </SettingsSection>
    </div>
  );
}
