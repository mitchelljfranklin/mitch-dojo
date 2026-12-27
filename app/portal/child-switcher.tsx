"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";

export const PORTAL_CHILD_COOKIE = "portal_child";
const PORTAL_CHILD_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

type PortalChildSwitcherProps = {
  members: Array<{ id: string; firstName: string; lastName: string }>;
  activeChildId: string;
};

function rememberPortalChild(childId: string) {
  document.cookie = `${PORTAL_CHILD_COOKIE}=${encodeURIComponent(childId)}; path=/portal; max-age=${PORTAL_CHILD_COOKIE_MAX_AGE_SECONDS}; samesite=lax`;
}

// Guardian households switch between children at the top of the portal. The
// chosen child is remembered in a plain (non-secret) cookie so the next visit
// opens on the child last viewed; ?child= always wins.
export function PortalChildSwitcher({
  members,
  activeChildId,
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
            href={`/portal?child=${child.id}`}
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
