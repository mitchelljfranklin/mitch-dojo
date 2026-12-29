export function getAuditEntityHref(
  entityType: string | null,
  entityId: string | null,
): string | null {
  if (!entityType || !entityId) return null;
  switch (entityType) {
    case "Student":
      return `/students/${entityId}`;
    case "Location":
      return "/admin/locations";
    case "User":
      return "/admin/users";
    case "Role":
      return "/admin/roles";
    case "Course":
      return `/classes/${entityId}`;
    case "NotificationLog":
      return "/admin/email-log";
    case "Invoice":
      return entityId.startsWith("#")
        ? null
        : `/memberships/invoices/${entityId}`;
    case "MembershipPlan":
      return "/memberships";
    case "Enrollment":
      return "/memberships";
    case "Payment":
      return "/memberships/invoices";
    case "Trainer":
      return "/trainers";
    case "Incident":
      return `/incidents/${entityId}`;
    case "ClassSession":
      return `/sessions/${entityId}`;
    case "Discipline":
      return "/belts";
    case "BeltRangeEntry":
      return "/belts";
    case "LearningPage":
      return `/admin/learning/${entityId}`;
    case "Household":
      return "/students/households";
    case "VerificationType":
      return "/admin/verifications";
    case "EmailCampaign":
      return `/admin/campaigns/${entityId}`;
    default:
      return null;
  }
}

export function formatAuditMetaJson(meta: unknown): string {
  return JSON.stringify(meta, null, 2);
}
