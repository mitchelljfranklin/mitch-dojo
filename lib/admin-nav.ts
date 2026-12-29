import { type Permission, PERMISSIONS, hasPermission } from "@/lib/permissions";

// The admin area's sections and groups, in display order. This is the single
// source of truth for the admin sidebar, the /admin directory landing page,
// and the /admin index permission gate — all must agree on which sections
// exist and who can see them. firstAccessibleAdminHref remains for callers
// that need a direct first-section link.
//
// Sections carry the same permission keys the old settings tabs enforced.
// A section the user cannot access is hidden, never greyed out. Labels live in
// the message catalogs under Nav.admin, keyed by labelKey.

export type AdminSection = {
  labelKey: string;
  href: string;
  permission: Permission;
  // Hidden when the optional learning-content module is switched off.
  requiresLearning?: boolean;
  // Extra search terms for the Admin home directory (not shown in the UI).
  keywords?: string[];
};

export type AdminNavOptions = {
  learningEnabled?: boolean;
};

export type AdminSectionGroup = {
  labelKey: string;
  sections: AdminSection[];
};

export const ADMIN_SECTION_GROUPS: readonly AdminSectionGroup[] = [
  {
    labelKey: "workspace",
    sections: [
      {
        labelKey: "general",
        href: "/admin/general",
        permission: PERMISSIONS.SETTINGS_MANAGE,
        keywords: [
          "school",
          "organization",
          "locale",
          "language",
          "country",
          "booking",
          "headline",
        ],
      },
      {
        labelKey: "appearance",
        href: "/admin/appearance",
        permission: PERMISSIONS.SETTINGS_MANAGE,
        keywords: [
          "branding",
          "logo",
          "colours",
          "colors",
          "radius",
          "width",
          "booking copy",
        ],
      },
    ],
  },
  {
    labelKey: "storage",
    sections: [
      {
        labelKey: "storage",
        href: "/admin/storage",
        permission: PERMISSIONS.SETTINGS_MANAGE,
        keywords: ["files", "s3", "azure", "blob", "uploads"],
      },
    ],
  },
  {
    labelKey: "programs",
    sections: [
      {
        labelKey: "memberships",
        href: "/admin/memberships",
        permission: PERMISSIONS.SETTINGS_MANAGE,
        keywords: [
          "currency",
          "billing",
          "invoices",
          "tax",
          "payments",
          "plans",
          "dues",
        ],
      },
      {
        labelKey: "communications",
        href: "/admin/communications",
        permission: PERMISSIONS.COMMUNICATIONS_EDIT,
        keywords: ["reminders", "notifications", "email toggles"],
      },
      {
        labelKey: "documents",
        href: "/admin/documents",
        permission: PERMISSIONS.SETTINGS_MANAGE,
        keywords: ["agreement", "agreements", "consent", "waivers", "signing"],
      },
      {
        labelKey: "learning",
        href: "/admin/learning",
        permission: PERMISSIONS.LEARNING_VIEW,
        requiresLearning: true,
        keywords: ["curriculum", "lessons", "portal content"],
      },
      {
        labelKey: "verifications",
        href: "/admin/verifications",
        permission: PERMISSIONS.SETTINGS_MANAGE,
        keywords: ["trainers", "credentials", "certificates", "expiry"],
      },
    ],
  },
  {
    labelKey: "email",
    sections: [
      {
        labelKey: "email",
        href: "/admin/email",
        permission: PERMISSIONS.SETTINGS_MANAGE,
        keywords: ["smtp", "mail server", "from address", "oauth"],
      },
      {
        labelKey: "templates",
        href: "/admin/templates",
        permission: PERMISSIONS.COMMUNICATIONS_EDIT,
        keywords: ["email copy", "subject", "body"],
      },
      {
        labelKey: "campaigns",
        href: "/admin/campaigns",
        permission: PERMISSIONS.COMMUNICATIONS_EDIT,
        keywords: ["bulk email", "newsletter", "mailout", "draft"],
      },
      {
        labelKey: "emailLog",
        href: "/admin/email-log",
        permission: PERMISSIONS.AUDIT_VIEW,
        keywords: ["delivery", "failed", "retry", "sent", "outbox"],
      },
    ],
  },
  {
    labelKey: "locations",
    sections: [
      {
        labelKey: "locations",
        href: "/admin/locations",
        permission: PERMISSIONS.LOCATIONS_EDIT,
        keywords: ["dojo sites", "check-in", "qr", "rooms"],
      },
      {
        labelKey: "breaks",
        href: "/admin/breaks",
        permission: PERMISSIONS.LOCATIONS_EDIT,
        keywords: ["holidays", "closures", "calendar"],
      },
    ],
  },
  {
    labelKey: "access",
    sections: [
      {
        labelKey: "users",
        href: "/admin/users",
        permission: PERMISSIONS.USERS_MANAGE,
        keywords: ["staff", "accounts", "passwords", "disable"],
      },
      {
        labelKey: "roles",
        href: "/admin/roles",
        permission: PERMISSIONS.ROLES_MANAGE,
        keywords: ["permissions", "rbac", "access"],
      },
      {
        labelKey: "signIn",
        href: "/admin/sign-in",
        permission: PERMISSIONS.SETTINGS_MANAGE,
        keywords: ["sso", "password", "security", "rate limits", "break-glass"],
      },
    ],
  },
  {
    labelKey: "platform",
    sections: [
      {
        labelKey: "audit",
        href: "/admin/audit",
        permission: PERMISSIONS.AUDIT_VIEW,
        keywords: ["activity", "history", "log", "export"],
      },
      {
        labelKey: "scheduling",
        href: "/admin/scheduling",
        permission: PERMISSIONS.SETTINGS_MANAGE,
        keywords: ["cron", "scheduler", "background jobs", "retention"],
      },
      {
        labelKey: "health",
        href: "/admin/health",
        permission: PERMISSIONS.SETTINGS_MANAGE,
        keywords: ["status", "database", "storage", "diagnostics"],
      },
    ],
  },
];

export const ALL_ADMIN_SECTIONS: readonly AdminSection[] =
  ADMIN_SECTION_GROUPS.flatMap((group) => group.sections);

export function findAdminSectionByHref(href: string): AdminSection | undefined {
  return ALL_ADMIN_SECTIONS.find((section) => section.href === href);
}

export function canAccessAdminSection(
  permissions: readonly string[],
  section: AdminSection,
  options?: AdminNavOptions,
): boolean {
  if (section.requiresLearning && options?.learningEnabled === false) {
    return false;
  }
  return hasPermission(permissions, section.permission);
}

export function listAccessibleAdminSections(
  permissions: readonly string[],
  options?: AdminNavOptions,
): AdminSection[] {
  return ALL_ADMIN_SECTIONS.filter((section) =>
    canAccessAdminSection(permissions, section, options),
  );
}

export function listAccessibleAdminGroups(
  permissions: readonly string[],
  options?: AdminNavOptions,
): { labelKey: string; sections: AdminSection[] }[] {
  return ADMIN_SECTION_GROUPS.map((group) => ({
    labelKey: group.labelKey,
    sections: group.sections.filter((section) =>
      canAccessAdminSection(permissions, section, options),
    ),
  })).filter((group) => group.sections.length > 0);
}

export function firstAccessibleAdminHref(
  permissions: readonly string[],
  options?: AdminNavOptions,
): string | null {
  return listAccessibleAdminSections(permissions, options)[0]?.href ?? null;
}

// Permissions that grant any visibility of the admin area — gates the header
// gear icon and the /admin route guard.
export const ADMIN_AREA_PERMISSIONS: readonly Permission[] = [
  ...new Set(ALL_ADMIN_SECTIONS.map((section) => section.permission)),
];

export function canAccessAdminArea(
  permissions: readonly string[],
  options?: AdminNavOptions,
): boolean {
  return listAccessibleAdminSections(permissions, options).length > 0;
}
