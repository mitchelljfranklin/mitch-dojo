import { getTranslations } from "next-intl/server";

import { env } from "@/lib/env";
import { sendSystemEmail, type SendEmailResult } from "@/lib/email/mailer";
import { getOrganizationSettings } from "@/lib/settings";

// Transactional learner-auth emails. These are system messages rather than
// admin-editable templates: the copy is translated to the school's default
// language and the links are built from APP_URL.

function appUrl(path: string): string {
  return `${env.APP_URL.replace(/\/$/, "")}${path}`;
}

export function buildLearnerInviteUrl(rawToken: string): string {
  return appUrl(`/learn/invite/${encodeURIComponent(rawToken)}`);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function learnerEmailContext() {
  const organization = await getOrganizationSettings();
  const translate = await getTranslations({
    locale: organization.defaultLocale,
    namespace: "Email",
  });
  return { organization, translate };
}

export async function sendLearnerInviteEmail(input: {
  to: string;
  rawToken: string;
  expiresAt: Date;
  recipientName: string;
  scopeLabel: string;
  sentById?: string;
}): Promise<SendEmailResult> {
  const { organization, translate } = await learnerEmailContext();
  const days = Math.max(
    1,
    Math.ceil((input.expiresAt.getTime() - Date.now()) / 86_400_000),
  );
  const inviteUrl = buildLearnerInviteUrl(input.rawToken);

  const subject = translate("learnerInviteSubject", {
    appName: organization.name,
  });
  const body = translate("learnerInviteBody", {
    name: escapeHtml(input.recipientName),
    scope: escapeHtml(input.scopeLabel),
    inviteUrl,
    days,
    appName: escapeHtml(organization.name),
  });

  return sendSystemEmail(input.to, "LEARNER_INVITE", subject, body, {
    sentById: input.sentById,
    assessmentId: `learner-invite:${input.to}`,
  });
}

export async function sendLearnerMagicLinkEmail(input: {
  to: string;
  rawToken: string;
  minutes: number;
  next?: string;
}): Promise<SendEmailResult> {
  const { organization, translate } = await learnerEmailContext();
  const magicParams = new URLSearchParams({ token: input.rawToken });
  if (input.next) magicParams.set("next", input.next);
  const signInUrl = appUrl(`/learn/auth/magic?${magicParams.toString()}`);

  return sendSystemEmail(
    input.to,
    "LEARNER_MAGIC_LINK",
    translate("learnerMagicLinkSubject", { appName: organization.name }),
    translate("learnerMagicLinkBody", {
      signInUrl,
      minutes: input.minutes,
      appName: escapeHtml(organization.name),
    }),
  );
}

export async function sendLearnerPasswordResetEmail(input: {
  to: string;
  rawToken: string;
  minutes: number;
}): Promise<SendEmailResult> {
  const { organization, translate } = await learnerEmailContext();
  const resetUrl = appUrl(
    `/learn/auth/reset/${encodeURIComponent(input.rawToken)}`,
  );

  return sendSystemEmail(
    input.to,
    "LEARNER_PASSWORD_RESET",
    translate("learnerPasswordResetSubject", { appName: organization.name }),
    translate("learnerPasswordResetBody", {
      resetUrl,
      minutes: input.minutes,
      appName: escapeHtml(organization.name),
    }),
  );
}
