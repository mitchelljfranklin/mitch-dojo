import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { SettingsSection } from "@/components/settings-section";
import { InfoCallout } from "@/components/info-callout";
import {
  FileText,
  History,
  MailOpen,
  Megaphone,
  Settings2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { requirePermission } from "@/lib/auth";
import { isLoopbackUrl, env } from "@/lib/env";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getEmailSettings } from "@/lib/settings";
import { isSmtpConfigured } from "@/lib/settings/email-status";

import { EmailForm } from "../email-form";
import { EmailTestForm } from "../email-test-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.email");
  return { title: translate("metaTitle") };
}

export default async function AdminEmailPage() {
  const user = await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.email");
  const email = await getEmailSettings();
  const configured = isSmtpConfigured(email.smtpHost);
  const canManageCommunications = hasPermission(
    user.permissions,
    PERMISSIONS.COMMUNICATIONS_EDIT,
  );
  const canViewEmailLog = hasPermission(
    user.permissions,
    PERMISSIONS.AUDIT_VIEW,
  );
  // Emails embed absolute links (logo, portal links, resets) built from
  // APP_URL — a loopback APP_URL breaks them for every real recipient, so
  // warn loudly the moment SMTP is configured against one.
  const loopbackWarning =
    configured && isLoopbackUrl(env.APP_URL)
      ? translate("loopbackWarning", { appUrl: env.APP_URL })
      : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={MailOpen}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            {canManageCommunications ? (
              <Button asChild variant="outline" size="sm">
                <UiLink href="/admin/templates">
                  <FileText aria-hidden="true" className="size-4" />
                  {translate("linkTemplates")}
                </UiLink>
              </Button>
            ) : null}
            {canViewEmailLog ? (
              <Button asChild variant="outline" size="sm">
                <UiLink href="/admin/email-log">
                  <History aria-hidden="true" className="size-4" />
                  {translate("linkEmailLog")}
                </UiLink>
              </Button>
            ) : null}
          </>
        }
      />

      {!configured ? (
        <InfoCallout tone="warning" title={translate("missingHostTitle")}>
          {translate("missingHostBody")}
        </InfoCallout>
      ) : null}

      {loopbackWarning ? (
        <InfoCallout tone="warning" title={translate("loopbackTitle")}>
          {loopbackWarning}
        </InfoCallout>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <SettingsSection
            icon={MailOpen}
            title={translate("cardTitle")}
            description={translate("cardDescription")}
            actions={
              <Badge
                className={
                  configured
                    ? "bg-success/10 text-success-text"
                    : "bg-warning/10 text-warning-text"
                }
              >
                {configured
                  ? translate("statusConfigured")
                  : translate("statusNotConfigured")}
              </Badge>
            }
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

          <EmailTestForm />
        </div>

        <aside className="min-w-0">
          <SectionCard
            title={translate("usesTitle")}
            description={translate("usesDescription")}
          >
            <div className="flex flex-col gap-4">
              <ul className="flex list-disc flex-col gap-2 ps-4 text-sm">
                <li>{translate("usesReminders")}</li>
                <li>{translate("usesCampaigns")}</li>
                <li>{translate("usesPortal")}</li>
                <li>{translate("usesAuth")}</li>
                <li>{translate("usesTest")}</li>
              </ul>
              <p className="text-muted-foreground text-xs">
                {translate("usesNote")}
              </p>
              <div className="border-border/60 flex flex-col gap-2 border-t pt-4 text-sm">
                {canManageCommunications ? (
                  <>
                    <UiLink
                      href="/admin/communications"
                      className="text-primary-text inline-flex items-center gap-2 underline-offset-4 hover:underline"
                    >
                      <Settings2 aria-hidden="true" className="size-4" />
                      {translate("linkCommunications")}
                    </UiLink>
                    <UiLink
                      href="/admin/templates"
                      className="text-primary-text inline-flex items-center gap-2 underline-offset-4 hover:underline"
                    >
                      <FileText aria-hidden="true" className="size-4" />
                      {translate("linkTemplates")}
                    </UiLink>
                    <UiLink
                      href="/admin/campaigns"
                      className="text-primary-text inline-flex items-center gap-2 underline-offset-4 hover:underline"
                    >
                      <Megaphone aria-hidden="true" className="size-4" />
                      {translate("linkCampaigns")}
                    </UiLink>
                  </>
                ) : null}
                {canViewEmailLog ? (
                  <UiLink
                    href="/admin/email-log"
                    className="text-primary-text inline-flex items-center gap-2 underline-offset-4 hover:underline"
                  >
                    <History aria-hidden="true" className="size-4" />
                    {translate("linkEmailLog")}
                  </UiLink>
                ) : null}
              </div>
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
