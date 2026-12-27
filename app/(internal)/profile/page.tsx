import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UserRound } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getUserAuthInfo } from "@/lib/db/users";

import { ProfileForm } from "./profile-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Profile");
  return { title: translate("metaTitle") };
}

export default async function ProfilePage() {
  const user = await requirePermission(PERMISSIONS.PROFILE_VIEW);
  const translate = await getTranslations("Profile");
  const authInfo = await getUserAuthInfo(user.id);
  const hasLocalPassword = authInfo?.hasLocalPassword ?? true;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader
        icon={UserRound}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <ProfileForm
        name={user.name ?? ""}
        email={user.email ?? ""}
        hasLocalPassword={hasLocalPassword}
      />
    </div>
  );
}
