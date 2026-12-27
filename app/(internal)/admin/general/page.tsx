import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Building2 } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getOrganizationSettings } from "@/lib/settings";

import { OrganizationForm } from "../organization-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.general");
  return { title: translate("metaTitle") };
}

export default async function AdminGeneralPage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.general");
  const organization = await getOrganizationSettings();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Building2}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <SettingsSection
        icon={Building2}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <OrganizationForm
          name={organization.name}
          supportEmail={organization.supportEmail}
          defaultCountry={organization.defaultCountry}
          defaultLocale={organization.defaultLocale}
        />
      </SettingsSection>
    </div>
  );
}
