import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Users } from "lucide-react";

import { AdminAccessTabs } from "@/components/admin-access-tabs";
import { PageHeader } from "@/components/page-header";
import { buildAdminAccessTabs } from "@/lib/admin-access";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { listStaffAccounts } from "@/lib/db/users";
import { listRoles } from "@/lib/db/roles";

import { UsersManager } from "../users-manager";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.users");
  return { title: translate("metaTitle") };
}

export default async function AdminUsersPage() {
  const currentUser = await requirePermission(PERMISSIONS.USERS_MANAGE);
  const translate = await getTranslations("Admin.users");
  const translateTabs = await getTranslations("Admin.accessTabs");
  const translateRoles = await getTranslations("Admin.roles");
  const translateAudit = await getTranslations("Admin.audit");
  const [staffAccounts, roles] = await Promise.all([
    listStaffAccounts(),
    listRoles(),
  ]);
  const roleOptions = roles.map((role) => ({ id: role.id, name: role.name }));
  const canViewRoles = hasPermission(
    currentUser.permissions,
    PERMISSIONS.ROLES_MANAGE,
  );
  const canViewAudit = hasPermission(
    currentUser.permissions,
    PERMISSIONS.AUDIT_VIEW,
  );
  const tabs = buildAdminAccessTabs({
    current: "users",
    canViewUsers: true,
    canViewRoles,
    canViewAudit,
    labels: {
      users: translateTabs("staff"),
      roles: translateRoles("title"),
      audit: translateAudit("title"),
    },
    counts: { users: staffAccounts.length, roles: roles.length },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Users}
        title={translateTabs("title")}
        description={translate("subtitle")}
      />

      <AdminAccessTabs label={translateTabs("aria")} items={tabs} />

      <UsersManager
        users={staffAccounts}
        roles={roleOptions}
        currentUserId={currentUser.id}
      />
    </div>
  );
}
