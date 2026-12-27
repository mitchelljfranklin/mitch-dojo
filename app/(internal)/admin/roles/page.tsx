import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { FlashToast } from "@/components/flash-toast";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listRoles } from "@/lib/db/roles";

import { RolesManager } from "../roles-manager";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.roles");
  return { title: translate("metaTitle") };
}

export default async function AdminRolesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requirePermission(PERMISSIONS.ROLES_MANAGE);
  const translate = await getTranslations("Admin.roles");
  const roles = await listRoles();
  const query = await searchParams;

  const roleViews = roles.map((role) => ({
    id: role.id,
    name: role.name,
    description: role.description,
    permissions: role.permissions,
    isSystem: role.isSystem,
    userCount: role._count.users,
  }));

  return (
    <div className="flex flex-col gap-6">
      {query.roleError ? (
        <FlashToast variant="error" message={query.roleError} />
      ) : null}
      <PageHeader
        icon={ShieldCheck}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <SettingsSection
        icon={ShieldCheck}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <RolesManager roles={roleViews} />
      </SettingsSection>
    </div>
  );
}
