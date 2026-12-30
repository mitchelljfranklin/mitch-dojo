import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ShieldCheck } from "lucide-react";

import { AdminAccessTabs } from "@/components/admin-access-tabs";
import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { FlashToast } from "@/components/flash-toast";
import { buildAdminAccessTabs } from "@/lib/admin-access";
import { requirePermission } from "@/lib/auth";
import {
  PERMISSIONS,
  hasAllPermissions,
  hasPermission,
} from "@/lib/permissions";
import { listRoles } from "@/lib/db/roles";
import { listStaffAccounts } from "@/lib/db/users";

import { RolesManager } from "../roles-manager";

import { normalizeSearchParams } from "@/lib/query-params";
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
  const user = await requirePermission(PERMISSIONS.ROLES_MANAGE);
  const translate = await getTranslations("Admin.roles");
  const translateTabs = await getTranslations("Admin.accessTabs");
  const translateAudit = await getTranslations("Admin.audit");
  const canViewUsers = hasPermission(
    user.permissions,
    PERMISSIONS.USERS_MANAGE,
  );
  const canViewAudit = hasPermission(user.permissions, PERMISSIONS.AUDIT_VIEW);
  const [roles, staffAccounts] = await Promise.all([
    listRoles(),
    canViewUsers ? listStaffAccounts() : Promise.resolve([]),
  ]);
  const query = normalizeSearchParams(await searchParams);
  const tabs = buildAdminAccessTabs({
    current: "roles",
    canViewUsers,
    canViewRoles: true,
    canViewAudit,
    labels: {
      users: translateTabs("staff"),
      roles: translate("title"),
      audit: translateAudit("title"),
    },
    counts: {
      ...(canViewUsers ? { users: staffAccounts.length } : {}),
      roles: roles.length,
    },
  });

  const roleViews = roles.map((role) => ({
    id: role.id,
    name: role.name,
    description: role.description,
    permissions: role.permissions,
    isSystem: role.isSystem,
    userCount: role._count.users,
  }));
  const manageableRoleIds = roleViews
    .filter((role) => hasAllPermissions(user.permissions, role.permissions))
    .map((role) => role.id);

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

      <AdminAccessTabs label={translateTabs("aria")} items={tabs} />

      <SettingsSection
        icon={ShieldCheck}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <RolesManager
          roles={roleViews}
          grantablePermissions={user.permissions}
          manageableRoleIds={manageableRoleIds}
        />
      </SettingsSection>
    </div>
  );
}
