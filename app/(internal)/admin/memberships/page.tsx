import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Wallet } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getMembershipsSettings } from "@/lib/settings";

import { MembershipsForm } from "../memberships-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.memberships");
  return { title: translate("metaTitle") };
}

export default async function AdminMembershipsPage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.memberships");
  const membershipsSettings = await getMembershipsSettings();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Wallet}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <SettingsSection
        icon={Wallet}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <MembershipsForm
          currency={membershipsSettings.currency}
          invoiceDueDays={membershipsSettings.invoiceDueDays}
          suspendAfterOverdueDays={membershipsSettings.suspendAfterOverdueDays}
          autoGenerateInvoices={membershipsSettings.autoGenerateInvoices}
          taxRatePercent={membershipsSettings.taxRatePercent}
          taxLabel={membershipsSettings.taxLabel}
          blockCheckinOnOutstandingAgreements={
            membershipsSettings.blockCheckinOnOutstandingAgreements
          }
        />
      </SettingsSection>
    </div>
  );
}
