"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  createCampaign,
  previewCampaignAudience,
  queueCampaignDraft,
  type CampaignAudiencePreview,
} from "@/lib/db/campaigns";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getField } from "@/lib/utils";
import { isPrismaNotFoundError } from "@/lib/prisma-errors";
import {
  campaignAudiencePreviewSchema,
  campaignIdSchema,
  campaignIntentSchema,
  campaignSchema,
} from "@/lib/schemas/campaign";

export type CampaignActionState =
  | { error: string }
  | { ok: true; message: string; resetToken?: string }
  | undefined;

export type CampaignPreviewResult =
  { ok: true; preview: CampaignAudiencePreview } | { error: string };

export async function previewCampaignAudienceAction(input: {
  audienceType: string;
  audienceRefId?: string | null;
}): Promise<CampaignPreviewResult> {
  await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.campaigns.errors");
  const parsed = campaignAudiencePreviewSchema.safeParse(input);
  if (!parsed.success) {
    return { error: translate("invalid") };
  }
  const { audienceType, audienceRefId } = parsed.data;
  const needsRef =
    audienceType === "LOCATION" ||
    audienceType === "DISCIPLINE" ||
    audienceType === "COURSE";
  if (needsRef && !audienceRefId) {
    return { error: translate("target") };
  }
  const preview = await previewCampaignAudience(audienceType, audienceRefId);
  return { ok: true, preview };
}

// Feeds useActionState — no revalidatePath (see AGENTS.md); the client
// refreshes via useActionFeedback.
export async function createCampaignAction(
  _previousState: CampaignActionState,
  formData: FormData,
): Promise<CampaignActionState> {
  const actor = await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.campaigns.errors");

  const parsed = campaignSchema.safeParse({
    subject: getField(formData, "subject"),
    body: getField(formData, "body"),
    audienceType: getField(formData, "audienceType") || "ALL",
    audienceRefId: getField(formData, "audienceRefId"),
  });
  if (!parsed.success) {
    return { error: translate("invalid") };
  }
  const intentParsed = campaignIntentSchema.safeParse(
    getField(formData, "intent") || "QUEUE",
  );
  if (!intentParsed.success) {
    return { error: translate("invalidIntent") };
  }
  const intent = intentParsed.data;

  const { audienceType } = parsed.data;
  const needsRef =
    audienceType === "LOCATION" ||
    audienceType === "DISCIPLINE" ||
    audienceType === "COURSE";
  if (needsRef && !parsed.data.audienceRefId) {
    return { error: translate("target") };
  }

  const { id, recipientCount, label } = await createCampaign({
    subject: parsed.data.subject,
    body: parsed.data.body,
    audienceType,
    audienceRefId: needsRef ? parsed.data.audienceRefId : null,
    createdById: actor.id,
    status: intent === "DRAFT" ? "DRAFT" : "QUEUED",
  });

  await logAudit(actor.id, AUDIT_ACTIONS.CREATE_CAMPAIGN, "EmailCampaign", id, {
    subject: parsed.data.subject,
    audience: label,
    recipients: recipientCount,
    draft: intent === "DRAFT",
  });

  const resetToken = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  if (intent === "DRAFT") {
    return {
      ok: true,
      message: translate("draftSaved"),
      resetToken,
    };
  }
  if (recipientCount === 0) {
    return {
      ok: true,
      message: translate("queuedNone"),
      resetToken,
    };
  }
  return {
    ok: true,
    message: translate("queued", { count: recipientCount }),
    resetToken,
  };
}

export async function queueCampaignDraftAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.campaigns.errors");
  const parsed = campaignIdSchema.safeParse({
    campaignId: getField(formData, "campaignId"),
  });
  if (!parsed.success) {
    redirect(
      `/admin/campaigns?campaignError=${encodeURIComponent(translate("invalid"))}`,
    );
  }

  let queued: boolean;
  try {
    queued = await queueCampaignDraft(parsed.data.campaignId);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      queued = false;
    } else {
      throw error;
    }
  }
  if (!queued) {
    redirect(
      `/admin/campaigns?campaignError=${encodeURIComponent(translate("queueDraftFailed"))}`,
    );
  }
  await logAudit(
    actor.id,
    AUDIT_ACTIONS.QUEUE_CAMPAIGN,
    "EmailCampaign",
    parsed.data.campaignId,
    { queuedDraft: true },
  );
  revalidatePath("/admin/campaigns");
  revalidatePath(`/admin/campaigns/${parsed.data.campaignId}`);
}
