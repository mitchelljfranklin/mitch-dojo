import { describe, expect, it } from "vitest";

import { getVisibleCreateMenuActions } from "@/lib/create-menu-actions";
import { PERMISSIONS } from "@/lib/permissions";

function keysFor(permissions: string[]): string[] {
  return getVisibleCreateMenuActions(permissions).map((action) => action.key);
}

describe("global create menu permissions", () => {
  it("gates student and class actions on their destination edit permissions", () => {
    expect(keysFor([PERMISSIONS.STUDENTS_CREATE])).toEqual([
      "student",
      "trial",
    ]);
    expect(keysFor([PERMISSIONS.CLASSES_EDIT])).toEqual(["class"]);
    expect(keysFor([])).toEqual([]);
  });

  it("requires memberships view and edit for the payment action", () => {
    expect(keysFor([PERMISSIONS.MEMBERSHIPS_VIEW])).toEqual([]);
    expect(keysFor([PERMISSIONS.MEMBERSHIPS_EDIT])).toEqual([]);
    expect(
      keysFor([PERMISSIONS.MEMBERSHIPS_VIEW, PERMISSIONS.MEMBERSHIPS_EDIT]),
    ).toEqual(["payment"]);
  });

  it("requires both incident view and manage for the incident action", () => {
    expect(keysFor([PERMISSIONS.INCIDENTS_VIEW])).toEqual([]);
    expect(keysFor([PERMISSIONS.INCIDENTS_MANAGE])).toEqual([]);
    expect(
      keysFor([PERMISSIONS.INCIDENTS_VIEW, PERMISSIONS.INCIDENTS_MANAGE]),
    ).toEqual(["incident"]);
  });
});

describe("global create menu shortcuts and household action", () => {
  it("exposes unique single-key shortcuts for the quick actions", () => {
    const shortcuts = getVisibleCreateMenuActions([
      PERMISSIONS.STUDENTS_VIEW,
      PERMISSIONS.STUDENTS_CREATE,
      PERMISSIONS.CLASSES_EDIT,
      PERMISSIONS.MEMBERSHIPS_VIEW,
      PERMISSIONS.MEMBERSHIPS_EDIT,
      PERMISSIONS.INCIDENTS_VIEW,
      PERMISSIONS.INCIDENTS_MANAGE,
    ])
      .map((action) => action.shortcut)
      .filter(Boolean);
    expect(shortcuts).toEqual(["s", "c", "p", "i"]);
    expect(new Set(shortcuts).size).toBe(shortcuts.length);
  });

  it("requires students:view plus create or edit for the household action", () => {
    expect(keysFor([PERMISSIONS.STUDENTS_VIEW])).toEqual([]);
    expect(keysFor([PERMISSIONS.STUDENTS_CREATE])).toEqual([
      "student",
      "trial",
    ]);
    expect(keysFor([PERMISSIONS.STUDENTS_EDIT])).toEqual([]);
    expect(
      keysFor([PERMISSIONS.STUDENTS_VIEW, PERMISSIONS.STUDENTS_EDIT]),
    ).toEqual(["household"]);
    expect(
      keysFor([PERMISSIONS.STUDENTS_VIEW, PERMISSIONS.STUDENTS_CREATE]),
    ).toEqual(["student", "trial", "household"]);
  });
});
