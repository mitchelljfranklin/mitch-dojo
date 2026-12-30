import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  allowed: true,
  access: {
    source: "token" as const,
    accountId: null,
    householdId: null,
    students: [{ id: "stu-1", firstName: "Aiko", lastName: "Tanaka" }],
  },
  document: {
    id: "doc-1",
    title: "Privacy notice",
    bodyMarkdown: "Body",
    enabled: true,
    version: 2,
    signatureCount: 0,
  } as Record<string, unknown> | null,
  signAgreementViaPortal: vi.fn(),
  logSystemAudit: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: () => mocks.allowed,
}));
vi.mock("@/lib/portal-access", () => ({
  getPortalAccess: async () => mocks.access,
  portalAccessHasStudent: (
    access: { students: { id: string }[] },
    studentId: string,
  ) => access.students.some((student) => student.id === studentId),
}));
vi.mock("@/lib/db/agreements", () => ({
  getAgreementDocumentById: async () => mocks.document,
  signAgreementViaPortal: mocks.signAgreementViaPortal,
}));
vi.mock("@/lib/db/audit", () => ({
  logSystemAudit: mocks.logSystemAudit,
  AUDIT_ACTIONS: { RECORD_AGREEMENT: "RECORD_AGREEMENT" },
}));

const { signPortalAgreementAction } = await import("./sign-action");

function signForm(fields: Record<string, string>): FormData {
  const form = new FormData();
  form.set("studentId", "stu-1");
  form.set("documentId", "doc-1");
  form.set("signedByName", "Aiko Tanaka");
  form.set("activeVersion", "2");
  form.set("confirmed", "on");
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

beforeEach(() => {
  mocks.allowed = true;
  mocks.document = {
    id: "doc-1",
    title: "Privacy notice",
    bodyMarkdown: "Body",
    enabled: true,
    version: 2,
    signatureCount: 0,
  };
  mocks.signAgreementViaPortal.mockReset();
  mocks.logSystemAudit.mockReset();
});

describe("signPortalAgreementAction", () => {
  it("rejects a stale submitted version without signing", async () => {
    const result = await signPortalAgreementAction(
      undefined,
      signForm({ activeVersion: "1" }),
    );
    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining("changed"),
      code: "versionChanged",
    });
    expect(mocks.signAgreementViaPortal).not.toHaveBeenCalled();
    expect(mocks.logSystemAudit).not.toHaveBeenCalled();
  });

  it("rejects a missing or empty version before schema coercion", async () => {
    const missing = signForm({});
    missing.delete("activeVersion");
    expect((await signPortalAgreementAction(undefined, missing))?.ok).toBe(
      false,
    );

    const empty = await signPortalAgreementAction(
      undefined,
      signForm({ activeVersion: "" }),
    );
    expect(empty?.ok).toBe(false);
    expect(mocks.signAgreementViaPortal).not.toHaveBeenCalled();
  });

  it("rejects when the conditional sign loses a concurrent publish race", async () => {
    mocks.signAgreementViaPortal.mockResolvedValue("version_changed");
    const result = await signPortalAgreementAction(undefined, signForm({}));
    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining("changed"),
      code: "versionChanged",
    });
    expect(mocks.logSystemAudit).not.toHaveBeenCalled();
  });

  it("reports unavailable when the document is disabled during signing", async () => {
    mocks.signAgreementViaPortal.mockResolvedValue("unavailable");
    const result = await signPortalAgreementAction(undefined, signForm({}));
    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining("no longer available"),
    });
    expect(mocks.logSystemAudit).not.toHaveBeenCalled();
  });

  it("returns a friendly unavailable state when the document was deleted mid-sign", async () => {
    mocks.signAgreementViaPortal.mockRejectedValueOnce(
      new Error("Document not found."),
    );
    const result = await signPortalAgreementAction(undefined, signForm({}));
    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining("no longer available"),
    });
    expect(mocks.logSystemAudit).not.toHaveBeenCalled();
  });

  it("signs and audits the matching version", async () => {
    mocks.signAgreementViaPortal.mockResolvedValue("signed");
    const result = await signPortalAgreementAction(undefined, signForm({}));
    expect(result?.ok).toBe(true);
    expect(mocks.signAgreementViaPortal).toHaveBeenCalledWith({
      studentId: "stu-1",
      documentId: "doc-1",
      signedByName: "Aiko Tanaka",
      expectedVersion: 2,
    });
    expect(mocks.logSystemAudit).toHaveBeenCalledWith(
      "RECORD_AGREEMENT",
      "Student",
      "stu-1",
      {
        documentId: "doc-1",
        method: "PORTAL",
        documentTitle: "Privacy notice",
        version: 2,
      },
    );
  });
});
