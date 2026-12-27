export type StaffStatusFilter = "" | "ACTIVE" | "DISABLED";

export function parseStaffStatusFilter(
  value: string | null | undefined,
): StaffStatusFilter {
  return value === "ACTIVE" || value === "DISABLED" ? value : "";
}

export function filterStaffAccounts<
  T extends { name: string; email: string; disabled: boolean },
>(users: T[], filters: { query: string; status: StaffStatusFilter }): T[] {
  const term = filters.query.trim().toLowerCase();
  return users.filter((user) => {
    if (filters.status === "ACTIVE" && user.disabled) return false;
    if (filters.status === "DISABLED" && !user.disabled) return false;
    if (!term) return true;
    return (
      user.name.toLowerCase().includes(term) ||
      user.email.toLowerCase().includes(term)
    );
  });
}

export type StaffSummary = {
  total: number;
  active: number;
  disabled: number;
  rolesInUse: number;
  roleNames: string[];
};

export function summarizeStaffAccounts(
  users: { disabled: boolean; roleId?: string; roleName?: string }[],
): StaffSummary {
  let active = 0;
  let disabled = 0;
  const roleKeys = new Set<string>();
  const roleNames = new Set<string>();
  for (const user of users) {
    if (user.disabled) disabled++;
    else active++;
    const key = user.roleId ?? user.roleName ?? "";
    if (key) roleKeys.add(key);
    if (user.roleName) roleNames.add(user.roleName);
  }
  return {
    total: users.length,
    active,
    disabled,
    rolesInUse: roleKeys.size,
    roleNames: [...roleNames].sort(),
  };
}
