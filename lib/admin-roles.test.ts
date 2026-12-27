import { describe, expect, it } from "vitest";

import { filterPermissionGroups } from "./admin-roles";

const GROUPS = [
  {
    resource: "students",
    permissions: [
      { key: "students:view" },
      { key: "students:edit" },
      { key: "students:delete" },
    ],
  },
  {
    resource: "administration",
    permissions: [{ key: "users:manage" }, { key: "roles:manage" }],
  },
];

const labels = {
  groupLabel: (resource: string) =>
    resource === "students" ? "Students" : "Administration",
  permissionLabel: (key: string) =>
    ({
      "students:view": "View students",
      "students:edit": "Edit students",
      "students:delete": "Delete students",
      "users:manage": "Manage users",
      "roles:manage": "Manage roles",
    })[key] ?? key,
};

describe("filterPermissionGroups", () => {
  it("returns every group for an empty query", () => {
    expect(filterPermissionGroups(GROUPS, "  ", labels)).toEqual(GROUPS);
  });

  it("matches permission labels or keys inside a group", () => {
    const byLabel = filterPermissionGroups(GROUPS, "edit", labels);
    expect(byLabel).toHaveLength(1);
    expect(byLabel[0]!.permissions.map((p) => p.key)).toEqual([
      "students:edit",
    ]);

    const byKey = filterPermissionGroups(GROUPS, "manage", labels);
    expect(byKey).toHaveLength(1);
    expect(byKey[0]!.resource).toBe("administration");
    expect(byKey[0]!.permissions).toHaveLength(2);
  });

  it("shows the whole group when the group label matches", () => {
    const result = filterPermissionGroups(GROUPS, "admin", labels);
    expect(result).toHaveLength(1);
    expect(result[0]!.permissions).toHaveLength(2);
  });

  it("returns no groups when nothing matches", () => {
    expect(filterPermissionGroups(GROUPS, "zzzz", labels)).toEqual([]);
  });
});
