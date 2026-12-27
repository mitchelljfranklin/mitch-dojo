import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { buildAdminAccessTabs } from "./admin-access";

vi.mock("@/components/ui/link", () => ({
  Link: ({
    className,
    variant: _variant,
    children,
    ...props
  }: {
    className?: string;
    variant?: string;
    children?: ReactNode;
  } & Record<string, unknown>) =>
    createElement("a", { className, ...props }, children),
}));

const { AdminAccessTabs } = await import("@/components/admin-access-tabs");

const labels = { users: "Staff", roles: "Roles", audit: "Audit log" };

describe("buildAdminAccessTabs", () => {
  it("keeps only permitted tabs in users, roles, audit order", () => {
    const tabs = buildAdminAccessTabs({
      current: "audit",
      canViewUsers: true,
      canViewRoles: false,
      canViewAudit: true,
      labels,
    });
    expect(tabs).toEqual([
      { href: "/admin/users", label: "Staff", active: false },
      { href: "/admin/audit", label: "Audit log", active: true },
    ]);
  });

  it("marks only the current section active", () => {
    const tabs = buildAdminAccessTabs({
      current: "roles",
      canViewUsers: true,
      canViewRoles: true,
      canViewAudit: true,
      labels,
    });
    expect(tabs.map((tab) => tab.active)).toEqual([false, true, false]);
  });

  it("attaches counts only where a number was supplied", () => {
    const tabs = buildAdminAccessTabs({
      current: "users",
      canViewUsers: true,
      canViewRoles: true,
      canViewAudit: true,
      labels,
      counts: { users: 4, roles: 3 },
    });
    expect(tabs[0]).toEqual({
      href: "/admin/users",
      label: "Staff",
      active: true,
      count: 4,
    });
    expect(tabs[1].count).toBe(3);
    expect("count" in tabs[2]).toBe(false);
  });

  it("returns no tabs when every section is denied", () => {
    expect(
      buildAdminAccessTabs({
        current: "users",
        canViewUsers: false,
        canViewRoles: false,
        canViewAudit: false,
        labels,
      }),
    ).toEqual([]);
  });
});

describe("AdminAccessTabs", () => {
  it("renders nothing when only one tab is visible", () => {
    const html = renderToStaticMarkup(
      createElement(AdminAccessTabs, {
        label: "Access sections",
        items: [
          {
            href: "/admin/users",
            label: "Staff",
            active: true,
            count: 2,
          },
        ],
      }),
    );
    expect(html).toBe("");
  });

  it("marks the active tab with aria-current and renders counts", () => {
    const html = renderToStaticMarkup(
      createElement(AdminAccessTabs, {
        label: "Access sections",
        items: [
          { href: "/admin/users", label: "Staff", active: false, count: 2 },
          { href: "/admin/roles", label: "Roles", active: true, count: 3 },
        ],
      }),
    );
    expect(html).toContain('aria-label="Access sections"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/href="\/admin\/roles"[^>]*aria-current="page"/);
    expect(html).toContain("Roles");
    expect(html).toContain("3");
  });
});
