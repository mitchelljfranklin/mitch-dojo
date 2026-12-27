import { PERMISSIONS, hasPermission, type Permission } from "@/lib/permissions";
import type { ImportKind } from "@/lib/imports/review";

const IMPORT_PERMISSIONS: Record<ImportKind, Permission> = {
  students: PERMISSIONS.STUDENTS_CREATE,
  attendance: PERMISSIONS.ATTENDANCE_MARK,
  belts: PERMISSIONS.BELTS_EDIT,
  memberships: PERMISSIONS.MEMBERSHIPS_EDIT,
};

export function otherImportLinks(
  current: ImportKind,
  permissions: string[],
): ImportKind[] {
  return (Object.keys(IMPORT_PERMISSIONS) as ImportKind[]).filter(
    (kind) =>
      kind !== current && hasPermission(permissions, IMPORT_PERMISSIONS[kind]),
  );
}
