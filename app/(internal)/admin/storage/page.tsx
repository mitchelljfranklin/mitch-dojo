import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { HardDrive } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getStorageSettingsView } from "@/lib/settings";

import { StorageForm } from "../storage-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.storage");
  return { title: translate("metaTitle") };
}

export default async function AdminStoragePage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.storage");
  const storageSettings = await getStorageSettingsView();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={HardDrive}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <SettingsSection
        icon={HardDrive}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <StorageForm defaults={storageSettings} />
      </SettingsSection>
    </div>
  );
}
