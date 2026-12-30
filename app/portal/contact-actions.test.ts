import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getTranslations: vi.fn(
    async (namespace: string) => (key: string) => `${namespace}.${key}`,
  ),
  getPortalAccess: vi.fn(),
  portalAccessHasStudent: vi.fn(),
  updatePortalContact: vi.fn(),
  updatePortalEmailPreference: vi.fn(),
  logSystemAudit: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: () => "203.0.113.10" }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: () => true }));
vi.mock("@/lib/db/audit", () => ({
  logSystemAudit: mocks.logSystemAudit,
  AUDIT_ACTIONS: {
    UPDATE_PORTAL_CONTACT: "UPDATE_PORTAL_CONTACT",
    UPDATE_EMAIL_PREFERENCE: "UPDATE_EMAIL_PREFERENCE",
  },
}));
vi.mock("@/lib/db/portal", () => ({
  updatePortalContact: mocks.updatePortalContact,
  updatePortalEmailPreference: mocks.updatePortalEmailPreference,
}));
vi.mock("@/lib/portal-access", () => ({
  getPortalAccess: mocks.getPortalAccess,
  portalAccessHasStudent: mocks.portalAccessHasStudent,
}));

const { updatePortalContactAction, updatePortalPreferencesAction } =
  await import("./contact-actions");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  data.set("studentId", "student-1");
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getPortalAccess.mockResolvedValue({ students: [{ id: "student-1" }] });
  mocks.portalAccessHasStudent.mockReturnValue(true);
  mocks.logSystemAudit.mockResolvedValue(undefined);
});

describe("portal contact actions stale student handling", () => {
  it("returns the namespaced expired message for preferences instead of a raw missing key", async () => {
    mocks.updatePortalEmailPreference.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    expect(
      await updatePortalPreferencesAction(undefined, form({ emailOptOut: "" })),
    ).toEqual({
      ok: false,
      message: "Portal.preferences.expired",
    });
    expect(mocks.logSystemAudit).not.toHaveBeenCalled();
  });

  it("returns the contact expired message when the student is gone", async () => {
    mocks.updatePortalContact.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    expect(
      await updatePortalContactAction(undefined, form({ email: "" })),
    ).toEqual({
      ok: false,
      message: "Portal.contact.expired",
    });
    expect(mocks.logSystemAudit).not.toHaveBeenCalled();
  });
});
