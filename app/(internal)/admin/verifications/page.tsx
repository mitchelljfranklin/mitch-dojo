import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { FlashToast } from "@/components/flash-toast";
import { BadgeCheck } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { SettingsSection } from "@/components/settings-section";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listVerificationTypes } from "@/lib/db/verifications";

import { VerificationTypesManager } from "./verification-types-manager";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.verifications");
  return { title: translate("metaTitle") };
}

type AdminVerificationsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function AdminVerificationsPage({
  searchParams,
}: AdminVerificationsPageProps) {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.verifications");
  const query = normalizeSearchParams(await searchParams);
  const types = await listVerificationTypes();

  return (
    <div className="flex flex-col gap-6">
      {query.error ? (
        <FlashToast message={query.error} variant="error" />
      ) : null}
      <PageHeader
        icon={BadgeCheck}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <SettingsSection
          icon={BadgeCheck}
          title={translate("cardTitle")}
          description={translate("cardDescription")}
        >
          <VerificationTypesManager types={types} />
        </SettingsSection>

        <div className="flex min-w-0 flex-col gap-4">
          <SectionCard title={translate("introTitle")}>
            <ul className="text-muted-foreground flex list-disc flex-col gap-2 ps-4 text-sm">
              <li>{translate("introRequired")}</li>
              <li>{translate("introExpiry")}</li>
              <li>{translate("introValidity")}</li>
            </ul>
          </SectionCard>
          <SectionCard title={translate("recordsTitle")}>
            <ul className="text-muted-foreground flex list-disc flex-col gap-2 ps-4 text-sm">
              <li>{translate("recordsOneCurrent")}</li>
              <li>{translate("recordsRenew")}</li>
              <li>{translate("recordsStatuses")}</li>
              <li>{translate("recordsWindow")}</li>
              <li>{translate("recordsDocs")}</li>
            </ul>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
