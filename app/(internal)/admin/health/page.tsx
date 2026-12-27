import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { HeartPulse } from "lucide-react";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";

import { HealthTab } from "../health-tab";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.health");
  return { title: translate("metaTitle") };
}

export default async function AdminHealthPage() {
  const user = await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.health");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={HeartPulse}
        title={translate("title")}
        description={translate("subtitle")}
      />
      <HealthTab permissions={user.permissions} />
    </div>
  );
}
