export type PermissionGroupForFilter = {
  resource: string;
  permissions: readonly { key: string }[];
};

export function filterPermissionGroups<T extends PermissionGroupForFilter>(
  groups: readonly T[],
  query: string,
  labels: {
    groupLabel: (resource: string) => string;
    permissionLabel: (key: string) => string;
  },
): T[] {
  const term = query.trim().toLowerCase();
  if (!term) return [...groups];
  const result: T[] = [];
  for (const group of groups) {
    const groupMatches = labels
      .groupLabel(group.resource)
      .toLowerCase()
      .includes(term);
    const permissions = groupMatches
      ? [...group.permissions]
      : group.permissions.filter(
          (permission) =>
            permission.key.toLowerCase().includes(term) ||
            labels.permissionLabel(permission.key).toLowerCase().includes(term),
        );
    if (permissions.length > 0) {
      result.push({ ...group, permissions });
    }
  }
  return result;
}
