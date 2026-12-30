import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(async () => ({ id: "staff-1" })),
  exportAuditLogs: vi.fn(),
  listAuditActions: vi.fn(() => ["UPDATE_LEARNING_PAGE"]),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/permissions", () => ({
  PERMISSIONS: { AUDIT_VIEW: "audit:view" },
}));
vi.mock("@/lib/db/audit", () => ({
  exportAuditLogs: mocks.exportAuditLogs,
  listAuditActions: mocks.listAuditActions,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(async () => {
    const messages: Record<string, string> = {
      "actions.UPDATE_LEARNING_PAGE": "Updated learning page",
      "settings.emailTemplatesReset": "Reset email templates",
    };
    const translate = (key: string) => messages[key] ?? key;
    return Object.assign(translate, { has: (key: string) => key in messages });
  }),
}));

const { GET } = await import("./route");

describe("GET /api/v1/audit", () => {
  it("writes resolved entity labels into the CSV export", async () => {
    mocks.exportAuditLogs.mockResolvedValue([
      {
        id: "log-1",
        action: "UPDATE_LEARNING_PAGE",
        entityType: "LearningPage",
        entityId: "page-1",
        entityName: "White Belt",
        entityExists: true,
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: { id: "staff-1", name: "Staff" },
      },
    ]);

    const response = await GET(
      new Request("http://localhost/api/v1/audit?format=csv"),
    );
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(csv).toContain("White Belt");
    expect(csv).toContain("Updated learning page");
    expect(csv).not.toContain(",LearningPage,");
  });

  it("uses the same translated setting labels as the audit table", async () => {
    mocks.exportAuditLogs.mockResolvedValue([
      {
        id: "log-setting",
        action: "UPDATE_SETTINGS",
        entityType: "Setting",
        entityId: "email-templates.reset",
        entityName: "Email-templates.reset",
        entityExists: true,
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: { id: "staff-1", name: "Staff" },
      },
    ]);
    const response = await GET(
      new Request("http://localhost/api/v1/audit?format=csv"),
    );
    const csv = await response.text();
    expect(csv).toContain("Reset email templates");
  });
});
