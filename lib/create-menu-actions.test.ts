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
      "household",
    ]);
    expect(keysFor([PERMISSIONS.CLASSES_EDIT])).toEqual(["class"]);
    expect(keysFor([])).toEqual([]);
  });

  it("gates the payment action on the invoices destination view permission", () => {
    expect(keysFor([PERMISSIONS.MEMBERSHIPS_VIEW])).toEqual(["payment"]);
    expect(keysFor([PERMISSIONS.MEMBERSHIPS_EDIT])).toEqual([]);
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
      PERMISSIONS.STUDENTS_CREATE,
      PERMISSIONS.CLASSES_EDIT,
      PERMISSIONS.MEMBERSHIPS_VIEW,
      PERMISSIONS.INCIDENTS_VIEW,
      PERMISSIONS.INCIDENTS_MANAGE,
    ])
      .map((action) => action.shortcut)
      .filter(Boolean);
    expect(shortcuts).toEqual(["s", "c", "p", "i"]);
    expect(new Set(shortcuts).size).toBe(shortcuts.length);
  });

  it("lets edit-only staff open the household sheet", () => {
    expect(keysFor([PERMISSIONS.STUDENTS_EDIT])).toEqual(["household"]);
  });
});
