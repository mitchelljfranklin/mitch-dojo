"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { buildPortalChildCookie } from "@/lib/portal-child";
import { buildPortalHref, type PortalTab } from "@/lib/portal-tabs";

type PortalChildSwitcherProps = {
  members: Array<{ id: string; firstName: string; lastName: string }>;
  activeChildId: string;
  activeTab: PortalTab;
};

function rememberPortalChild(childId: string) {
  document.cookie = buildPortalChildCookie(childId);
}

// Guardian households switch between children at the top of the portal. The
// chosen child is remembered in a plain (non-secret) cookie so the next visit
// opens on the child last viewed; ?child= always wins.
export function PortalChildSwitcher({
  members,
  activeChildId,
  activeTab,
}: PortalChildSwitcherProps) {
  const translate = useTranslations("Portal");

  return (
    <nav
      aria-label={translate("childSwitcher.label")}
      className="flex flex-wrap gap-2"
    >
      {members.map((child) => (
        <Button
          key={child.id}
          asChild
          size="sm"
          variant={child.id === activeChildId ? "default" : "outline"}
        >
          <Link
            href={buildPortalHref({ tab: activeTab, childId: child.id })}
            aria-current={child.id === activeChildId ? "page" : undefined}
            onClick={() => rememberPortalChild(child.id)}
          >
            <UserRound className="size-4" aria-hidden="true" />
            <span dir="auto">
              {child.firstName} {child.lastName}
            </span>
          </Link>
        </Button>
      ))}
    </nav>
  );
}
