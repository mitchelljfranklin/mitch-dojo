export type AdminAccessSection = "users" | "roles" | "audit";

export type AdminAccessTab = {
  href: string;
  label: string;
  active: boolean;
  count?: number;
};

const SECTION_ORDER: AdminAccessSection[] = ["users", "roles", "audit"];

const SECTION_HREFS: Record<AdminAccessSection, string> = {
  users: "/admin/users",
  roles: "/admin/roles",
  audit: "/admin/audit",
};

export function buildAdminAccessTabs({
  current,
  canViewUsers,
  canViewRoles,
  canViewAudit,
  labels,
  counts,
}: {
  current: AdminAccessSection;
  canViewUsers: boolean;
  canViewRoles: boolean;
  canViewAudit: boolean;
  labels: Record<AdminAccessSection, string>;
  counts?: Partial<Record<AdminAccessSection, number>>;
}): AdminAccessTab[] {
  const visibility: Record<AdminAccessSection, boolean> = {
    users: canViewUsers,
    roles: canViewRoles,
    audit: canViewAudit,
  };
  const tabs: AdminAccessTab[] = [];
  for (const section of SECTION_ORDER) {
    if (!visibility[section]) continue;
    const count = counts?.[section];
    tabs.push({
      href: SECTION_HREFS[section],
      label: labels[section],
      active: section === current,
      ...(typeof count === "number" ? { count } : {}),
    });
  }
  return tabs;
}
