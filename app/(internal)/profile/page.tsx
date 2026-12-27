import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Clock, KeyRound, LogOut, ShieldCheck, UserRound } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/lib/actions/auth";
import { requirePermission } from "@/lib/auth";
import { ALL_PERMISSIONS, PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getLastStaffLoginAt, getStaffProfile } from "@/lib/db/users";

import { ProfileDetailsForm, ProfilePasswordForm } from "./profile-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Profile");
  return { title: translate("metaTitle") };
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default async function ProfilePage() {
  const user = await requirePermission(PERMISSIONS.PROFILE_VIEW);
  const translate = await getTranslations("Profile");
  const formatter = await getFormatter();
  const [profile, lastSignInAt] = await Promise.all([
    getStaffProfile(user.id),
    getLastStaffLoginAt(user.id),
  ]);

  const name = profile?.name ?? user.name ?? "";
  const email = profile?.email ?? user.email ?? "";
  const roleName = profile?.roleName ?? user.roleName ?? "";
  const permissions = profile?.permissions ?? user.permissions ?? [];
  const hasLocalPassword = profile?.hasLocalPassword ?? true;
  const hasAllFeatures = ALL_PERMISSIONS.every((permission) =>
    permissions.includes(permission),
  );
  const canManageRoles = hasPermission(permissions, PERMISSIONS.ROLES_MANAGE);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={UserRound}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <SettingsSection
            icon={UserRound}
            title={translate("account.title")}
            description={translate("account.description")}
          >
            <div className="flex flex-col gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="bg-primary/10 text-primary-text grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold"
                >
                  {getInitials(name)}
                </span>
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-medium" dir="auto">
                    {name}
                  </span>
                  <span
                    className="text-muted-foreground truncate text-xs"
                    dir="auto"
                  >
                    {email}
                  </span>
                </div>
                {roleName ? (
                  <Badge variant="secondary" className="ms-auto">
                    {roleName}
                  </Badge>
                ) : null}
              </div>
              <ProfileDetailsForm
                name={name}
                email={email}
                hasLocalPassword={hasLocalPassword}
              />
            </div>
          </SettingsSection>

          <SettingsSection
            icon={KeyRound}
            title={translate("password.title")}
            description={translate("password.description")}
          >
            <ProfilePasswordForm hasLocalPassword={hasLocalPassword} />
          </SettingsSection>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <SettingsSection
            icon={ShieldCheck}
            title={translate("roleAccess.title")}
          >
            <div className="flex flex-col gap-4 text-sm">
              <dl className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {translate("roleAccess.role")}
                  </dt>
                  <dd>
                    <Badge variant="secondary" dir="auto">
                      {roleName}
                    </Badge>
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {translate("roleAccess.permissions")}
                  </dt>
                  <dd>
                    <Badge
                      variant="secondary"
                      className={
                        hasAllFeatures
                          ? "bg-success/10 text-success-text text-xs"
                          : "text-xs"
                      }
                    >
                      {hasAllFeatures
                        ? translate("roleAccess.allFeatures")
                        : translate("roleAccess.permissionCount", {
                            count: permissions.length,
                          })}
                    </Badge>
                  </dd>
                </div>
              </dl>
              <p className="text-muted-foreground text-xs">
                {translate("roleAccess.note")}
              </p>
              {canManageRoles ? (
                <div>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/admin/roles">
                      <ShieldCheck className="size-4" aria-hidden="true" />
                      {translate("roleAccess.manageRoles")}
                    </Link>
                  </Button>
                </div>
              ) : null}
            </div>
          </SettingsSection>

          <SettingsSection icon={Clock} title={translate("session.title")}>
            <div className="flex flex-col gap-4 text-sm">
              <dl className="flex flex-col gap-3">
                <div className="flex flex-col gap-0.5">
                  <dt className="text-muted-foreground">
                    {translate("session.signedInAs")}
                  </dt>
                  <dd className="min-w-0 font-medium break-words" dir="auto">
                    {name}
                  </dd>
                  <dd
                    className="text-muted-foreground min-w-0 text-xs break-words"
                    dir="auto"
                  >
                    {email}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-muted-foreground">
                    {translate("session.lastSignIn")}
                  </dt>
                  <dd className="text-muted-foreground">
                    {lastSignInAt
                      ? formatter.dateTime(lastSignInAt, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : translate("session.lastSignInUnknown")}
                  </dd>
                </div>
              </dl>
              <form action={signOutAction}>
                <Button type="submit" size="sm" variant="outline">
                  <LogOut className="size-4" aria-hidden="true" />
                  {translate("session.signOut")}
                </Button>
              </form>
            </div>
          </SettingsSection>
        </aside>
      </div>
    </div>
  );
}
