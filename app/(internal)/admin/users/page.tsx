import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Users } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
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
  const [staffAccounts, roles] = await Promise.all([
    listStaffAccounts(),
    listRoles(),
  ]);
  const roleOptions = roles.map((role) => ({ id: role.id, name: role.name }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Users}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <SettingsSection
        icon={Users}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <UsersManager
          users={staffAccounts}
          roles={roleOptions}
          currentUserId={currentUser.id}
        />
      </SettingsSection>
    </div>
  );
}
