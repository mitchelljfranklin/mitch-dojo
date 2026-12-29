import { describe, expect, it } from "vitest";

import { formatAuditMetaJson, getAuditEntityHref } from "./audit-display";

describe("getAuditEntityHref", () => {
  it("returns routes for known entities", () => {
    expect(getAuditEntityHref("Student", "stu1")).toBe("/students/stu1");
    expect(getAuditEntityHref("Invoice", "inv9")).toBe(
      "/memberships/invoices/inv9",
    );
    expect(getAuditEntityHref("Invoice", "#1042")).toBeNull();
    expect(getAuditEntityHref("Payment", "inv9")).toBe("/memberships/invoices");
    expect(getAuditEntityHref("VerificationType", "vt1")).toBe(
      "/admin/verifications",
    );
    expect(getAuditEntityHref("EmailCampaign", "camp1")).toBe(
      "/admin/campaigns/camp1",
    );
    expect(getAuditEntityHref("Discipline", "d1")).toBe("/belts");
    expect(getAuditEntityHref("LearningPage", "p1")).toBe("/admin/learning/p1");
    expect(getAuditEntityHref("Household", "h1")).toBe("/students/households");
  });

  it("returns null instead of # for unknown entities and settings", () => {
    expect(getAuditEntityHref("Setting", "memberships")).toBeNull();
    expect(getAuditEntityHref("UnknownEntity", "p1")).toBeNull();
    expect(getAuditEntityHref("Student", null)).toBeNull();
    expect(getAuditEntityHref(null, "x")).toBeNull();
  });
});

describe("formatAuditMetaJson", () => {
  it("pretty prints metadata JSON", () => {
    expect(formatAuditMetaJson({ status: "ACTIVE", count: 2 })).toBe(
      '{\n  "status": "ACTIVE",\n  "count": 2\n}',
    );
    expect(formatAuditMetaJson(null)).toBe("null");
  });
});
