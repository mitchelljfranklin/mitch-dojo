import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  getFormatter: vi.fn(async () => ({})),
  createPortalLink: vi.fn(),
  createHouseholdPortalLink: vi.fn(),
  getEmailSettings: vi.fn(),
  getOrganizationSettings: vi.fn(),
  sendEmail: vi.fn(),
  logAudit: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
  getFormatter: mocks.getFormatter,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    student: { findUnique: vi.fn() },
    household: { findUnique: vi.fn() },
  },
}));
vi.mock("@/lib/db/portal", () => ({
  createPortalLink: mocks.createPortalLink,
  createHouseholdPortalLink: mocks.createHouseholdPortalLink,
}));
vi.mock("@/lib/settings", () => ({
  getEmailSettings: mocks.getEmailSettings,
  getOrganizationSettings: mocks.getOrganizationSettings,
}));
vi.mock("@/lib/email/mailer", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: { SEND_PORTAL_LINK: "SEND_PORTAL_LINK" },
}));
vi.mock("@/lib/env", () => ({ env: { APP_URL: "http://localhost:3000" } }));

const { sendHouseholdPortalLinkAction, sendPortalLinkAction } =
  await import("./portal");

function form(field: string, value: string): FormData {
  const data = new FormData();
  data.set(field, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.getEmailSettings.mockResolvedValue({ smtpHost: "smtp.example.test" });
  mocks.getOrganizationSettings.mockResolvedValue({ name: "Dojo" });
});

describe("portal link stale targets", () => {
  it("returns missingStudent/missingHousehold instead of throwing", async () => {
    mocks.createPortalLink.mockRejectedValueOnce(
      new Error("Student not found."),
    );
    expect(
      await sendPortalLinkAction(undefined, form("studentId", "gone")),
    ).toEqual({ error: "missingStudent" });

    mocks.createHouseholdPortalLink.mockRejectedValueOnce(
      new Error("Household not found."),
    );
    expect(
      await sendHouseholdPortalLinkAction(
        undefined,
        form("householdId", "gone"),
      ),
    ).toEqual({ error: "missingHousehold" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});
