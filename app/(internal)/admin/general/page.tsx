import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Building2 } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getAppearanceSettings, getOrganizationSettings } from "@/lib/settings";

import { OrganizationForm } from "../organization-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.general");
  return { title: translate("metaTitle") };
}

export default async function AdminGeneralPage() {
  const user = await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.general");
  const [organization, appearance] = await Promise.all([
    getOrganizationSettings(),
    getAppearanceSettings(),
  ]);
  const canManageAppearance = hasPermission(
    user.permissions,
    PERMISSIONS.SETTINGS_MANAGE,
  );
  const canManageLocations = hasPermission(
    user.permissions,
    PERMISSIONS.LOCATIONS_EDIT,
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Building2}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <OrganizationForm
        name={organization.name}
        supportEmail={organization.supportEmail}
        defaultCountry={organization.defaultCountry}
        defaultLocale={organization.defaultLocale}
        bookingHeadline={appearance.bookingHeadline}
        bookingDescription={appearance.bookingDescription}
        learningEnabled={organization.learningEnabled}
        canManageAppearance={canManageAppearance}
        canManageLocations={canManageLocations}
      />
    </div>
  );
}
