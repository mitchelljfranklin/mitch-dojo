import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getAppearanceSettings, getOrganizationSettings } from "@/lib/settings";

import { AppearanceForm } from "../appearance-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.appearance");
  return { title: translate("metaTitle") };
}

export default async function AdminAppearancePage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const [appearance, organization] = await Promise.all([
    getAppearanceSettings(),
    getOrganizationSettings(),
  ]);

  return (
    <AppearanceForm
      organizationName={organization.name}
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
  );
}
