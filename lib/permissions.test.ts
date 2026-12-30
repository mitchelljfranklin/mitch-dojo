import { describe, expect, it } from "vitest";

import {
  ALL_PERMISSIONS,
  PERMISSION_GROUPS,
  PERMISSIONS,
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_NAMES,
  countValidPermissions,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  isValidPermission,
  summarizeRolePermissions,
} from "./permissions";

describe("permission catalog", () => {
  it("contains 28 unique permissions and groups each exactly once", () => {
    expect(ALL_PERMISSIONS).toHaveLength(28);
    expect(new Set(ALL_PERMISSIONS).size).toBe(28);

    const grouped = PERMISSION_GROUPS.flatMap((group) =>
      group.permissions.map((permission) => permission.key),
    );
    expect(grouped).toHaveLength(ALL_PERMISSIONS.length);
    expect(new Set(grouped)).toEqual(new Set(ALL_PERMISSIONS));
    for (const permission of grouped) {
      expect(isValidPermission(permission)).toBe(true);
    }
  });
});

describe("system role definitions", () => {
  const byName = new Map(
    SYSTEM_ROLE_DEFINITIONS.map((role) => [role.name, role.permissions]),
  );

  it("defines Admin, Trainer and Viewer with their documented sizes", () => {
    expect(SYSTEM_ROLE_DEFINITIONS.map((role) => role.name)).toEqual([
      SYSTEM_ROLE_NAMES.ADMIN,
      SYSTEM_ROLE_NAMES.TRAINER,
      SYSTEM_ROLE_NAMES.VIEWER,
    ]);
    expect(byName.get(SYSTEM_ROLE_NAMES.ADMIN)).toHaveLength(28);
    expect(byName.get(SYSTEM_ROLE_NAMES.TRAINER)).toHaveLength(16);
    expect(byName.get(SYSTEM_ROLE_NAMES.VIEWER)).toHaveLength(8);
  });

  it("gives Admin every permission and Viewer read-only views", () => {
    expect(new Set(byName.get(SYSTEM_ROLE_NAMES.ADMIN))).toEqual(
      new Set(ALL_PERMISSIONS),
    );
    for (const permission of byName.get(SYSTEM_ROLE_NAMES.VIEWER) ?? []) {
      expect(permission).toMatch(/:view$/);
    }
  });

  it("keeps Trainer out of administration and destructive permissions", () => {
    const trainer = new Set(byName.get(SYSTEM_ROLE_NAMES.TRAINER));
    expect(trainer.has(PERMISSIONS.STUDENTS_MEDICAL)).toBe(true);
    expect(trainer.has(PERMISSIONS.LEARNING_AUTHOR)).toBe(true);
    expect(trainer.has(PERMISSIONS.STUDENTS_DELETE)).toBe(false);
    expect(trainer.has(PERMISSIONS.USERS_MANAGE)).toBe(false);
    expect(trainer.has(PERMISSIONS.ROLES_MANAGE)).toBe(false);
    expect(trainer.has(PERMISSIONS.SETTINGS_MANAGE)).toBe(false);
    expect(trainer.has(PERMISSIONS.COMMUNICATIONS_EDIT)).toBe(false);
  });
});

describe("permission helpers", () => {
  it("checks single, any and all permissions", () => {
    const held = [PERMISSIONS.STUDENTS_VIEW, PERMISSIONS.BELTS_VIEW];
    expect(hasPermission(held, PERMISSIONS.STUDENTS_VIEW)).toBe(true);
    expect(hasPermission(held, PERMISSIONS.STUDENTS_EDIT)).toBe(false);
    expect(
      hasAnyPermission(held, [
        PERMISSIONS.STUDENTS_EDIT,
        PERMISSIONS.BELTS_VIEW,
      ]),
    ).toBe(true);
    expect(hasAnyPermission(held, [PERMISSIONS.STUDENTS_EDIT])).toBe(false);
    expect(
      hasAllPermissions(held, [
        PERMISSIONS.STUDENTS_VIEW,
        PERMISSIONS.BELTS_VIEW,
      ]),
    ).toBe(true);
    expect(
      hasAllPermissions(held, [
        PERMISSIONS.STUDENTS_VIEW,
        PERMISSIONS.BELTS_EDIT,
      ]),
    ).toBe(false);
  });

  it("validates and counts only known permissions", () => {
    expect(isValidPermission(PERMISSIONS.STUDENTS_VIEW)).toBe(true);
    expect(isValidPermission("unknown:permission")).toBe(false);
    expect(
      countValidPermissions([
        PERMISSIONS.STUDENTS_VIEW,
        "bogus:key",
        PERMISSIONS.STUDENTS_VIEW,
      ]),
    ).toBe(2);
  });

  it("summarises role permission group coverage", () => {
    const empty = summarizeRolePermissions([]);
    expect(empty.every((group) => group.coverage === "none")).toBe(true);
    expect(empty.find((group) => group.resource === "students")).toMatchObject({
      granted: 0,
      total: 5,
      coverage: "none",
    });

    const viewer = summarizeRolePermissions(
      SYSTEM_ROLE_DEFINITIONS.find(
        (role) => role.name === SYSTEM_ROLE_NAMES.VIEWER,
      )!.permissions,
    );
    expect(viewer.find((group) => group.resource === "students")).toMatchObject(
      {
        granted: 1,
        total: 5,
        coverage: "partial",
      },
    );
    expect(viewer.find((group) => group.resource === "profile")).toMatchObject({
      granted: 1,
      total: 1,
      coverage: "full",
    });

    const admin = summarizeRolePermissions(ALL_PERMISSIONS);
    expect(admin.every((group) => group.coverage === "full")).toBe(true);
  });
});
