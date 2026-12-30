import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import type { StudentDetailTab } from "@/lib/schemas/student";

export type StudentDetailAccess = {
  canViewAttendance: boolean;
  canViewBelts: boolean;
  canViewAttendanceRate: boolean;
};

export function getStudentDetailAccess(
  permissions: readonly string[],
): StudentDetailAccess {
  const canViewAttendance = hasPermission(
    permissions,
    PERMISSIONS.ATTENDANCE_VIEW,
  );
  return {
    canViewAttendance,
    canViewBelts: hasPermission(permissions, PERMISSIONS.BELTS_VIEW),
    canViewAttendanceRate:
      canViewAttendance &&
      hasPermission(permissions, PERMISSIONS.ANALYTICS_VIEW),
  };
}

export function resolveStudentDetailTab(
  requestedTab: StudentDetailTab,
  access: Pick<StudentDetailAccess, "canViewAttendance" | "canViewBelts">,
): StudentDetailTab {
  if (requestedTab === "attendance" && !access.canViewAttendance) {
    return "overview";
  }
  if (requestedTab === "belts" && !access.canViewBelts) {
    return "overview";
  }
  return requestedTab;
}
