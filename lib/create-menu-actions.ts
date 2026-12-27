import { PERMISSIONS, hasPermission, type Permission } from "@/lib/permissions";

export type CreateMenuActionKey =
  "student" | "trial" | "class" | "payment" | "incident" | "household";

export type CreateMenuAction = {
  key: CreateMenuActionKey;
  href: string;
  permissions: readonly Permission[];
  match?: "all" | "any";
  shortcut?: string;
};

export const CREATE_MENU_ACTIONS: readonly CreateMenuAction[] = [
  {
    key: "student",
    href: "/students/new",
    permissions: [PERMISSIONS.STUDENTS_CREATE],
    shortcut: "s",
  },
  {
    key: "trial",
    href: "/students/new?status=TRIAL",
    permissions: [PERMISSIONS.STUDENTS_CREATE],
  },
  {
    key: "class",
    href: "/classes/new",
    permissions: [PERMISSIONS.CLASSES_EDIT],
    shortcut: "c",
  },
  {
    key: "payment",
    href: "/memberships/invoices?status=OPEN",
    permissions: [PERMISSIONS.MEMBERSHIPS_VIEW],
    shortcut: "p",
  },
  {
    key: "incident",
    href: "/incidents?new=1",
    permissions: [PERMISSIONS.INCIDENTS_VIEW, PERMISSIONS.INCIDENTS_MANAGE],
    shortcut: "i",
  },
  {
    key: "household",
    href: "/students/households?new=1",
    permissions: [PERMISSIONS.STUDENTS_CREATE, PERMISSIONS.STUDENTS_EDIT],
    match: "any",
  },
];

export function getVisibleCreateMenuActions(
  permissions: string[],
): CreateMenuAction[] {
  return CREATE_MENU_ACTIONS.filter((action) =>
    action.match === "any"
      ? action.permissions.some((permission) =>
          hasPermission(permissions, permission),
        )
      : action.permissions.every((permission) =>
          hasPermission(permissions, permission),
        ),
  );
}
