import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";

import { AppSidebar } from "@/components/app-sidebar";
import { AdminNavButton } from "@/components/admin-nav-button";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { canAccessAdminArea } from "@/lib/admin-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { UserMenu } from "@/components/user-menu";
import { PageMain } from "@/components/page-main";
import { ScrollToTop } from "@/components/scroll-to-top";
import { ScrollLockFix } from "@/components/scroll-lock-fix";
import { KeyboardShortcuts } from "@/components/keyboard-shortcuts";
import { GlobalCreateMenu } from "@/components/global-create-menu";
import { IdleTimer } from "@/components/idle-timer";
import { requireUser } from "@/lib/auth";
import {
  getAppearanceSettings,
  getOperationsSettings,
  getOrganizationSettings,
} from "@/lib/settings";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { countNewTrials } from "@/lib/db/trials";
import { parseSidebarOpen, SIDEBAR_STATE_COOKIE } from "@/lib/view-preference";

export default async function InternalLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await requireUser();
  const canStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const [organization, appearance, operations, newTrialsCount] =
    await Promise.all([
      getOrganizationSettings(),
      getAppearanceSettings(),
      getOperationsSettings(),
      canStudents ? countNewTrials() : Promise.resolve(0),
    ]);
  // Sync permission helper from lib/permissions (not the async auth.ts
  // hasPermission — different signature, and the layout needs any-of logic).
  const canAccessAdmin = canAccessAdminArea(user.permissions, {
    learningEnabled: organization.learningEnabled,
  });
  const translate = await getTranslations("Common");
  const cookieStore = await cookies();
  const sidebarOpen = parseSidebarOpen(
    cookieStore.get(SIDEBAR_STATE_COOKIE)?.value,
  );

  return (
    <>
      <ScrollLockFix />
      <IdleTimer timeoutMinutes={operations.sessionTimeoutMinutes} />
      <KeyboardShortcuts permissions={user.permissions} />
      <SidebarProvider defaultOpen={sidebarOpen}>
        <AppSidebar
          orgName={organization.name}
          permissions={user.permissions}
          hasLogo={Boolean(appearance.logoKey)}
          logoKey={appearance.logoKey ?? ""}
          logoDarkKey={appearance.logoDarkKey ?? ""}
          newTrialsCount={newTrialsCount}
          learningEnabled={organization.learningEnabled}
        />
        <SidebarInset>
          <header className="bg-background sticky top-0 z-10 flex h-[var(--app-header-height)] items-center gap-2 border-b px-4">
            <SidebarTrigger label={translate("toggleSidebar")} />
            <Separator orientation="vertical" className="me-2 h-4" />
            <div className="flex-1" />
            <GlobalCreateMenu permissions={user.permissions} />
            {canAccessAdmin ? <AdminNavButton /> : null}
            <LocaleSwitcher />
            <ThemeToggle />
            <UserMenu
              name={user.name ?? user.email ?? translate("account")}
              email={user.email ?? ""}
              role={user.roleName}
              canViewProfile={hasPermission(
                user.permissions,
                PERMISSIONS.PROFILE_VIEW,
              )}
            />
          </header>
          <PageMain pageWidth={appearance.pageWidth}>{children}</PageMain>
          <ScrollToTop />
        </SidebarInset>
      </SidebarProvider>
    </>
  );
}
