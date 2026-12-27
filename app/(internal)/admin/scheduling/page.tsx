import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { CalendarClock } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getCronSettings } from "@/lib/settings";

import { SchedulingForm } from "../scheduling-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.scheduling");
  return { title: translate("metaTitle") };
}

export default async function AdminSchedulingPage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.scheduling");
  const [cronLastRunRow, cronSettings] = await Promise.all([
    prisma.appSetting.findUnique({ where: { key: "cron.lastRun" } }),
    getCronSettings(),
  ]);
  const cronLastRun =
    cronLastRunRow && typeof cronLastRunRow.value === "string"
      ? cronLastRunRow.value
      : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={CalendarClock}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <SettingsSection
        icon={CalendarClock}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <SchedulingForm
          cronLastRun={cronLastRun}
          internalSchedulerEnabled={cronSettings.internalSchedulerEnabled}
        />
      </SettingsSection>
    </div>
  );
}
