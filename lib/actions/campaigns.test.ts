import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  createCampaign: vi.fn(),
  previewCampaignAudience: vi.fn(),
  queueCampaignDraft: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/db/campaigns", () => ({
  createCampaign: mocks.createCampaign,
  previewCampaignAudience: mocks.previewCampaignAudience,
  queueCampaignDraft: mocks.queueCampaignDraft,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    CREATE_CAMPAIGN: "CREATE_CAMPAIGN",
    QUEUE_CAMPAIGN: "QUEUE_CAMPAIGN",
  },
}));

const { createCampaignAction } = await import("./campaigns");

function campaignForm(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.createCampaign.mockResolvedValue({
    id: "campaign-1",
    recipientCount: 4,
    label: "Members with an overdue balance",
  });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("createCampaignAction", () => {
  it("logs the campaign subject snapshot for saved drafts", async () => {
    const result = await createCampaignAction(
      undefined,
      campaignForm({
        subject: "Spring grading news",
        body: "Hello {{studentName}}, see you on the mats.",
        audienceType: "OVERDUE",
        intent: "DRAFT",
      }),
    );

    expect(result).toMatchObject({ ok: true, message: "draftSaved" });
    expect(mocks.createCampaign).toHaveBeenCalledWith({
      subject: "Spring grading news",
      body: "Hello {{studentName}}, see you on the mats.",
      audienceType: "OVERDUE",
      audienceRefId: null,
      createdById: "staff-1",
      status: "DRAFT",
    });
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "CREATE_CAMPAIGN",
      "EmailCampaign",
      "campaign-1",
      {
        subject: "Spring grading news",
        audience: "Members with an overdue balance",
        recipients: 4,
        draft: true,
      },
    );
  });
});
