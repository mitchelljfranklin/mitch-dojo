import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Palette } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getAppearanceSettings } from "@/lib/settings";

import { AppearanceForm } from "../appearance-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.appearance");
  return { title: translate("metaTitle") };
}

export default async function AdminAppearancePage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.appearance");
  const appearance = await getAppearanceSettings();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Palette}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <SettingsSection
        icon={Palette}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <AppearanceForm
          primaryHex={appearance.primaryHex}
          secondaryHex={appearance.secondaryHex}
          hasLogo={Boolean(appearance.logoKey)}
          logoKey={appearance.logoKey ?? ""}
          hasLogoDark={Boolean(appearance.logoDarkKey)}
          logoDarkKey={appearance.logoDarkKey ?? ""}
          emailLogoVariant={appearance.emailLogoVariant}
          borderRadius={appearance.borderRadius}
          pageWidth={appearance.pageWidth}
          bookingHeadline={appearance.bookingHeadline}
          bookingDescription={appearance.bookingDescription}
        />
      </SettingsSection>
    </div>
  );
}
