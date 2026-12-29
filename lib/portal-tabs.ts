export const PORTAL_TABS = [
  "overview",
  "classes",
  "progress",
  "billing",
  "documents",
  "details",
] as const;

export type PortalTab = (typeof PORTAL_TABS)[number];

export const DEFAULT_PORTAL_TAB: PortalTab = "overview";

export const LEGACY_PORTAL_HASH_TABS: Record<string, PortalTab> = {
  "next-class": "overview",
  attention: "overview",
  progress: "progress",
  account: "billing",
  upcoming: "classes",
  documents: "documents",
  details: "details",
  attendance: "progress",
  record: "details",
};

function isPortalTab(value: string | undefined): value is PortalTab {
  return (
    value !== undefined && (PORTAL_TABS as readonly string[]).includes(value)
  );
}

export function parsePortalTab(
  value: string | string[] | undefined,
): PortalTab {
  const candidate = Array.isArray(value) ? value[0] : value;
  return isPortalTab(candidate) ? candidate : DEFAULT_PORTAL_TAB;
}

export function buildPortalHref(options: {
  tab?: PortalTab;
  childId?: string | null;
}): string {
  const tab = options.tab ?? DEFAULT_PORTAL_TAB;
  const params = new URLSearchParams();
  if (tab !== DEFAULT_PORTAL_TAB) params.set("tab", tab);
  if (options.childId) params.set("child", options.childId);
  const query = params.toString();
  return query ? `/portal?${query}` : "/portal";
}

export function legacyPortalHashTab(hash: string): PortalTab | null {
  const key = hash.replace(/^#/, "").toLowerCase();
  if (!Object.hasOwn(LEGACY_PORTAL_HASH_TABS, key)) return null;
  return LEGACY_PORTAL_HASH_TABS[key] ?? null;
}
