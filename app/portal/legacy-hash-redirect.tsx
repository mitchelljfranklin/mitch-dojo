"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import {
  buildPortalHref,
  legacyPortalHashTab,
  type PortalTab,
} from "@/lib/portal-tabs";

export function PortalLegacyHashRedirect({
  activeTab,
}: {
  activeTab: PortalTab;
}) {
  const router = useRouter();

  useEffect(() => {
    const redirectFromHash = () => {
      const targetTab = legacyPortalHashTab(window.location.hash);
      if (!targetTab || targetTab === activeTab) return;
      const childId = new URLSearchParams(window.location.search).get("child");
      router.replace(buildPortalHref({ tab: targetTab, childId }));
    };
    redirectFromHash();
    window.addEventListener("hashchange", redirectFromHash);
    return () => window.removeEventListener("hashchange", redirectFromHash);
  }, [activeTab, router]);

  return null;
}
