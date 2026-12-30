import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Ban, CheckCircle2, ShieldCheck, Users } from "lucide-react";

import { AdminAccessTabs } from "@/components/admin-access-tabs";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { buildAdminAccessTabs } from "@/lib/admin-access";
import { summarizeStaffAccounts } from "@/lib/admin-users";
import { requirePermission } from "@/lib/auth";
import {
  PERMISSIONS,
  hasAllPermissions,
  hasPermission,
  SYSTEM_ROLE_NAMES,
} from "@/lib/permissions";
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
  const assignableRoles = roles.filter((role) =>
    hasAllPermissions(currentUser.permissions, role.permissions),
  );
  const assignableRoleIds = new Set(assignableRoles.map((role) => role.id));
  const roleOptions = assignableRoles.map((role) => ({
    id: role.id,
    name: role.name,
    permissions: role.permissions,
  }));
  const manageableUserIds = staffAccounts
    .filter((account) => assignableRoleIds.has(account.roleId))
    .map((account) => account.id);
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
  const summary = summarizeStaffAccounts(staffAccounts);
  const systemRoleNames = new Set<string>(Object.values(SYSTEM_ROLE_NAMES));
  const roleLabelsInUse = summary.roleNames.map((roleName) =>
    systemRoleNames.has(roleName)
      ? translateRoles(`systemRoles.${roleName}`)
      : roleName,
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Users}
        title={translateTabs("title")}
        description={translate("subtitle")}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={translate("kpis.total")}
          value={summary.total}
          note={translate("kpis.totalNote")}
          tone="neutral"
          icon={<Users aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("kpis.active")}
          value={summary.active}
          note={translate("kpis.activeNote")}
          tone="success"
          icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("kpis.disabled")}
          value={summary.disabled}
          note={translate("kpis.disabledNote")}
          tone="warning"
          icon={<Ban aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("kpis.rolesInUse")}
          value={summary.rolesInUse}
          note={
            roleLabelsInUse.length > 0
              ? roleLabelsInUse.join(", ")
              : translate("kpis.noRoles")
          }
          tone="info"
          icon={<ShieldCheck aria-hidden="true" className="size-4" />}
        />
      </div>

      <AdminAccessTabs label={translateTabs("aria")} items={tabs} />

      <UsersManager
        users={staffAccounts}
        roles={roleOptions}
        manageableUserIds={manageableUserIds}
        currentUserId={currentUser.id}
        canViewRoles={canViewRoles}
      />
    </div>
  );
}
