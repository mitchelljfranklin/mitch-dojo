"use server";

import { getTranslations } from "next-intl/server";

import { redirect } from "next/navigation";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { isSmtpConfigured } from "@/lib/settings/email-status";
import {
  createLearnerInvite,
  deleteLearnerAccount,
  getLearnerInviteTarget,
  revokeLearnerInvite,
  setLearnerAccountDisabled,
  type LearnerInviteTarget,
} from "@/lib/db/learners";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import {
  buildLearnerInviteUrl,
  sendLearnerInviteEmail,
} from "@/lib/email/learner";
import { getEmailSettings } from "@/lib/settings";
import { parseIdParam } from "@/lib/query-params";
import {
  isPrismaForeignKeyError,
  isPrismaNotFoundError,
} from "@/lib/prisma-errors";

export type LearnerInviteState =
  { error: string } | { ok: true; message: string } | undefined;

export type LearnerInviteSendState =
  | {
      ok: true;
      emailed: boolean;
      message: string;
      email: string;
      inviteUrl: string;
      expiresAt: string;
    }
  | { error: string }
  | undefined;

export type LearnerInviteTargetState =
  | {
      ok: true;
      target: LearnerInviteTarget;
      smtpConfigured: boolean;
    }
  | { error: string };

async function requireInviteAccess() {
  const user = await requirePermission(PERMISSIONS.LEARNING_INVITE);
  if (!hasPermission(user.permissions, PERMISSIONS.STUDENTS_VIEW)) {
    redirect("/dashboard");
  }
  return user;
}

export async function loadLearnerInviteTargetAction(
  studentId: string | null,
  householdId: string | null,
): Promise<LearnerInviteTargetState> {
  await requireInviteAccess();
  const translate = await getTranslations("LearningInvite");
  const parsedStudentId = parseIdParam(
    typeof studentId === "string" ? studentId : undefined,
  );
  const parsedHouseholdId = parseIdParam(
    typeof householdId === "string" ? householdId : undefined,
  );
  if (Boolean(parsedStudentId) === Boolean(parsedHouseholdId)) {
    return { error: translate("missingScope") };
  }
  const target = await getLearnerInviteTarget({
    studentId: parsedStudentId,
    householdId: parsedHouseholdId,
  });
  if (!target) {
    return { error: translate("noRecipient") };
  }
  const { smtpHost } = await getEmailSettings();
  return {
    ok: true,
    target,
    smtpConfigured: isSmtpConfigured(smtpHost),
  };
}

// Staff-triggered learner invite. State-fed (no revalidatePath); the caller
// shows a toast and stays on the record. When email is unavailable or fails,
// the invite is still created and its one-time link is returned for copying.
export async function sendLearnerInviteAction(
  _previousState: LearnerInviteSendState,
  formData: FormData,
): Promise<LearnerInviteSendState> {
  const user = await requireInviteAccess();
  const translate = await getTranslations("LearningInvite");

  const studentId = parseIdParam(String(formData.get("studentId") ?? ""));
  const householdId = parseIdParam(String(formData.get("householdId") ?? ""));
  if (Boolean(studentId) === Boolean(householdId)) {
    return { error: translate("missingScope") };
  }

  const target = await getLearnerInviteTarget({
    studentId,
    householdId,
  });
  if (!target) {
    return { error: translate("noRecipient") };
  }
  const recipientKey = String(formData.get("recipientKey") ?? "");
  const recipient =
    target.recipients.find((option) => option.value === recipientKey) ??
    target.recipients[0];
  if (!recipient) {
    return { error: translate("noRecipient") };
  }

  let invite: Awaited<ReturnType<typeof createLearnerInvite>>;
  try {
    invite = await createLearnerInvite({
      email: recipient.email,
      name: recipient.name,
      studentId: studentId || null,
      householdId: householdId || null,
      createdById: user.id,
    });
  } catch (error: unknown) {
    if (isPrismaForeignKeyError(error) || isPrismaNotFoundError(error)) {
      return { error: translate("noRecipient") };
    }
    throw error;
  }
  const inviteUrl = buildLearnerInviteUrl(invite.rawToken);
  const { smtpHost } = await getEmailSettings();
  let emailed = false;
  let emailFailed = false;
  if (isSmtpConfigured(smtpHost)) {
    try {
      const result = await sendLearnerInviteEmail({
        to: recipient.email,
        rawToken: invite.rawToken,
        expiresAt: invite.expiresAt,
        recipientName: recipient.name,
        scopeLabel: target.scopeLabel,
        sentById: user.id,
      });
      emailed = result.ok;
      emailFailed = !result.ok;
    } catch {
      emailFailed = true;
    }
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.SEND_LEARNER_INVITE,
    studentId ? "Student" : "Household",
    studentId || householdId,
    { email: recipient.email, emailed, emailFailed },
  );

  return {
    ok: true,
    emailed,
    message: emailed
      ? translate("sent", { email: recipient.email })
      : emailFailed
        ? translate("emailFailed", { email: recipient.email })
        : translate("linkCreated", { email: recipient.email }),
    email: recipient.email,
    inviteUrl,
    expiresAt: invite.expiresAt.toISOString(),
  };
}

export async function setLearnerAccountDisabledAction(
  _previousState: LearnerInviteState,
  formData: FormData,
): Promise<LearnerInviteState> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  const translate = await getTranslations("LearningInvite");
  const accountId = String(formData.get("accountId") ?? "");
  const disabled = formData.get("disabled") === "true";
  if (!accountId) {
    return { error: translate("missingAccount") };
  }

  let account: Awaited<ReturnType<typeof setLearnerAccountDisabled>>;
  try {
    account = await setLearnerAccountDisabled(accountId, disabled);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      return { error: translate("missingAccount") };
    }
    throw error;
  }
  if (!account) {
    return { error: translate("missingAccount") };
  }

  await logAudit(
    user.id,
    disabled
      ? AUDIT_ACTIONS.DISABLE_LEARNER_ACCOUNT
      : AUDIT_ACTIONS.ENABLE_LEARNER_ACCOUNT,
    "LearnerAccount",
    accountId,
    { email: account.email },
  );

  return {
    ok: true,
    message: disabled
      ? translate("accountDisabled", { email: account.email })
      : translate("accountEnabled", { email: account.email }),
  };
}

export async function deleteLearnerAccountAction(
  _previousState: LearnerInviteState,
  formData: FormData,
): Promise<LearnerInviteState> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  const translate = await getTranslations("LearningInvite");
  const accountId = String(formData.get("accountId") ?? "");
  if (!accountId) {
    return { error: translate("missingAccount") };
  }

  let email: string | null;
  try {
    email = await deleteLearnerAccount(accountId);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      return { error: translate("missingAccount") };
    }
    throw error;
  }
  if (!email) {
    return { error: translate("missingAccount") };
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.DELETE_LEARNER_ACCOUNT,
    "LearnerAccount",
    accountId,
    { email },
  );

  return { ok: true, message: translate("accountDeleted", { email }) };
}

export async function revokeLearnerInviteAction(
  _previousState: LearnerInviteState,
  formData: FormData,
): Promise<LearnerInviteState> {
  const user = await requirePermission(PERMISSIONS.LEARNING_INVITE);
  const translate = await getTranslations("LearningInvite");
  const inviteId = String(formData.get("inviteId") ?? "");
  if (!inviteId) {
    return { error: translate("missingInvite") };
  }

  const revoked = await revokeLearnerInvite(inviteId);
  if (!revoked) {
    return { error: translate("revokeFailed") };
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.REVOKE_LEARNER_INVITE,
    "LearnerInvite",
    inviteId,
    { email: revoked.email },
  );
  return { ok: true, message: translate("revoked") };
}
