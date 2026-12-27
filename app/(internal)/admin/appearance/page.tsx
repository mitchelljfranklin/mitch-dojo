import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getLatestSettingUpdate } from "@/lib/db/audit";
import { getAppearanceSettings, getOrganizationSettings } from "@/lib/settings";

import { AppearanceForm } from "../appearance-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.appearance");
  return { title: translate("metaTitle") };
}

export default async function AdminAppearancePage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const [appearance, organization, latestUpdate] = await Promise.all([
    getAppearanceSettings(),
    getOrganizationSettings(),
    getLatestSettingUpdate("appearance"),
  ]);

  return (
    <AppearanceForm
      organizationName={organization.name}
      lastUpdatedAt={latestUpdate?.createdAt.toISOString() ?? null}
      lastUpdatedByName={latestUpdate?.userName ?? null}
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
