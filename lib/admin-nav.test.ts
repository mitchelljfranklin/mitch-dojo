import { describe, expect, it } from "vitest";

import en from "../messages/en.json";
import es from "../messages/es.json";
import {
  ADMIN_SECTION_GROUPS,
  ALL_ADMIN_SECTIONS,
  ADMIN_AREA_PERMISSIONS,
  canAccessAdminArea,
  firstAccessibleAdminHref,
  findAdminSectionByHref,
  listAccessibleAdminGroups,
  listAccessibleAdminSections,
} from "@/lib/admin-nav";
import { ALL_PERMISSIONS, PERMISSIONS } from "@/lib/permissions";

describe("admin nav definition", () => {
  it("exposes every former settings tab as a section", () => {
    const hrefs = ALL_ADMIN_SECTIONS.map((section) => section.href);
    expect(hrefs).toEqual([
      "/admin/general",
      "/admin/appearance",
      "/admin/storage",
      "/admin/memberships",
      "/admin/communications",
      "/admin/documents",
      "/admin/learning",
      "/admin/verifications",
      "/admin/email",
      "/admin/templates",
      "/admin/campaigns",
      "/admin/email-log",
      "/admin/locations",
      "/admin/breaks",
      "/admin/users",
      "/admin/roles",
      "/admin/sign-in",
      "/admin/audit",
      "/admin/scheduling",
      "/admin/health",
    ]);
  });

  it("resolves every section by its own href", () => {
    for (const section of ALL_ADMIN_SECTIONS) {
      expect(findAdminSectionByHref(section.href)?.labelKey).toBe(
        section.labelKey,
      );
    }
  });

  it("shows a full admin every section", () => {
    const accessible = listAccessibleAdminSections([...ALL_PERMISSIONS]);
    expect(accessible).toHaveLength(ALL_ADMIN_SECTIONS.length);
    expect(firstAccessibleAdminHref([...ALL_PERMISSIONS])).toBe(
      "/admin/general",
    );
  });

  it("shows an audit-only role only the audit sections", () => {
    const accessible = listAccessibleAdminSections([PERMISSIONS.AUDIT_VIEW]);
    expect(accessible.map((section) => section.href)).toEqual([
      "/admin/email-log",
      "/admin/audit",
    ]);
    expect(firstAccessibleAdminHref([PERMISSIONS.AUDIT_VIEW])).toBe(
      "/admin/email-log",
    );
  });

  it("shows a locations-manager only the locations sections", () => {
    const accessible = listAccessibleAdminSections([
      PERMISSIONS.LOCATIONS_EDIT,
    ]);
    expect(accessible.map((section) => section.href)).toEqual([
      "/admin/locations",
      "/admin/breaks",
    ]);
  });

  it("shows a users-manager only the users section", () => {
    const accessible = listAccessibleAdminSections([PERMISSIONS.USERS_MANAGE]);
    expect(accessible.map((section) => section.href)).toEqual(["/admin/users"]);
  });

  it("groups accessible sections and drops empty groups", () => {
    const auditGroups = listAccessibleAdminGroups([PERMISSIONS.AUDIT_VIEW]);
    expect(auditGroups.map((group) => group.labelKey)).toEqual([
      "email",
      "platform",
    ]);
    expect(
      auditGroups.flatMap((group) =>
        group.sections.map((section) => section.href),
      ),
    ).toEqual(["/admin/email-log", "/admin/audit"]);

    const trainerGroups = listAccessibleAdminGroups([
      PERMISSIONS.LEARNING_VIEW,
    ]);
    expect(trainerGroups).toHaveLength(1);
    expect(trainerGroups[0]!.sections.map((section) => section.href)).toEqual([
      "/admin/learning",
    ]);

    expect(listAccessibleAdminGroups([])).toEqual([]);
  });

  it("hides the learning section when learning content is disabled", () => {
    expect(
      listAccessibleAdminSections([...ALL_PERMISSIONS], {
        learningEnabled: false,
      }).map((section) => section.href),
    ).not.toContain("/admin/learning");
    expect(
      listAccessibleAdminGroups([PERMISSIONS.LEARNING_VIEW], {
        learningEnabled: false,
      }),
    ).toEqual([]);
    expect(
      firstAccessibleAdminHref([PERMISSIONS.LEARNING_VIEW], {
        learningEnabled: false,
      }),
    ).toBeNull();
    expect(
      listAccessibleAdminSections([...ALL_PERMISSIONS], {
        learningEnabled: true,
      }).map((section) => section.href),
    ).toContain("/admin/learning");
    expect(
      canAccessAdminArea([PERMISSIONS.LEARNING_VIEW], {
        learningEnabled: false,
      }),
    ).toBe(false);
  });

  it("denies the whole area with no admin permissions", () => {
    expect(
      listAccessibleAdminSections([PERMISSIONS.PROFILE_VIEW]),
    ).toHaveLength(0);
    expect(firstAccessibleAdminHref([])).toBeNull();
    expect(canAccessAdminArea([PERMISSIONS.PROFILE_VIEW])).toBe(false);
  });

  it("derives the area gate from the sections themselves", () => {
    const expected = [
      ...new Set(ALL_ADMIN_SECTIONS.map((section) => section.permission)),
    ];
    expect(ADMIN_AREA_PERMISSIONS).toEqual(expected);
    for (const permission of ADMIN_AREA_PERMISSIONS) {
      expect(canAccessAdminArea([permission]), permission).toBe(true);
    }
  });

  it("keeps group labels unique", () => {
    const labels = ADMIN_SECTION_GROUPS.map((group) => group.labelKey);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("provides directory keywords for common search terms", () => {
    expect(findAdminSectionByHref("/admin/memberships")?.keywords).toContain(
      "currency",
    );
    expect(findAdminSectionByHref("/admin/memberships")?.keywords).toContain(
      "billing",
    );
    expect(findAdminSectionByHref("/admin/email")?.keywords).toContain("smtp");
    expect(findAdminSectionByHref("/admin/documents")?.keywords).toContain(
      "agreement",
    );
  });

  it("has a translated group and section label in every catalog", () => {
    const groupLabels = en.Nav.admin.groups as Record<string, string>;
    const sectionLabels = en.Nav.admin.sections as Record<string, string>;
    const spanishGroupLabels = es.Nav.admin.groups as Record<string, string>;
    const spanishSectionLabels = es.Nav.admin.sections as Record<
      string,
      string
    >;

    for (const group of ADMIN_SECTION_GROUPS) {
      expect(groupLabels[group.labelKey], group.labelKey).toBeTruthy();
      expect(spanishGroupLabels[group.labelKey], group.labelKey).toBeTruthy();
      for (const section of group.sections) {
        expect(sectionLabels[section.labelKey], section.labelKey).toBeTruthy();
        expect(
          spanishSectionLabels[section.labelKey],
          section.labelKey,
        ).toBeTruthy();
      }
    }
  });
});
