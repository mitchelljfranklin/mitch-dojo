import { PERMISSIONS, hasPermission, type Permission } from "@/lib/permissions";

export type CreateMenuActionKey =
  "student" | "trial" | "class" | "payment" | "incident";

export type CreateMenuAction = {
  key: CreateMenuActionKey;
  href: string;
  permissions: readonly Permission[];
};

export const CREATE_MENU_ACTIONS: readonly CreateMenuAction[] = [
  {
    key: "student",
    href: "/students/new",
    permissions: [PERMISSIONS.STUDENTS_CREATE],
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
  },
  {
    key: "payment",
    href: "/memberships/invoices?status=OPEN",
    permissions: [PERMISSIONS.MEMBERSHIPS_VIEW],
  },
  {
    key: "incident",
    href: "/incidents?new=1",
    permissions: [PERMISSIONS.INCIDENTS_VIEW, PERMISSIONS.INCIDENTS_MANAGE],
  },
];

export function getVisibleCreateMenuActions(
  permissions: string[],
): CreateMenuAction[] {
  return CREATE_MENU_ACTIONS.filter((action) =>
    action.permissions.every((permission) =>
      hasPermission(permissions, permission),
    ),
  );
}
