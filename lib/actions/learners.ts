"use server";

import { getTranslations } from "next-intl/server";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  createLearnerInvite,
  deleteLearnerAccount,
  revokeLearnerInvite,
} from "@/lib/db/learners";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { sendLearnerInviteEmail } from "@/lib/email/learner";
import { getEmailSettings } from "@/lib/settings";

export type LearnerInviteState =
  { error: string } | { ok: true; message: string } | undefined;

type InviteRecipient = {
  email: string;
  name: string;
  scopeLabel: string;
};

async function resolveStudentRecipient(
  studentId: string,
): Promise<InviteRecipient | null> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      firstName: true,
      lastName: true,
      email: true,
      guardianName: true,
      guardianEmail: true,
    },
  });
  if (!student) return null;

  // Guardian-first: the guardian usually owns the inbox for a junior member.
  const email = student.guardianEmail?.trim() || student.email?.trim() || "";
  if (!email) return null;

  const fullName = `${student.firstName} ${student.lastName}`;
  return {
    email,
    name: student.guardianName?.trim() || fullName,
    scopeLabel: fullName,
  };
}

async function resolveHouseholdRecipient(
  householdId: string,
): Promise<InviteRecipient | null> {
  const household = await prisma.household.findUnique({
    where: { id: householdId },
    select: {
      name: true,
      contactName: true,
      contactEmail: true,
      students: {
        select: { email: true, guardianEmail: true },
      },
    },
  });
  if (!household) return null;

  const email =
    household.contactEmail?.trim() ||
    household.students
      .map((student) => student.email?.trim() || student.guardianEmail?.trim())
      .find((value): value is string => Boolean(value)) ||
    "";
  if (!email) return null;

  return {
    email,
    name: household.contactName?.trim() || household.name,
    scopeLabel: household.name,
  };
}

// Staff-triggered learner invite. State-fed (no revalidatePath); the caller
// shows a toast and stays on the record.
export async function sendLearnerInviteAction(
  _previousState: LearnerInviteState,
  formData: FormData,
): Promise<LearnerInviteState> {
  const user = await requirePermission(PERMISSIONS.LEARNING_INVITE);
  const translate = await getTranslations("LearningInvite");

  const studentId = String(formData.get("studentId") ?? "");
  const householdId = String(formData.get("householdId") ?? "");
  if (Boolean(studentId) === Boolean(householdId)) {
    return { error: translate("missingScope") };
  }

  const { smtpHost } = await getEmailSettings();
  if (!smtpHost) {
    return { error: translate("smtp") };
  }

  const recipient = studentId
    ? await resolveStudentRecipient(studentId)
    : await resolveHouseholdRecipient(householdId);
  if (!recipient) {
    return { error: translate("noRecipient") };
  }

  const invite = await createLearnerInvite({
    email: recipient.email,
    name: recipient.name,
    studentId: studentId || null,
    householdId: householdId || null,
    createdById: user.id,
  });

  const result = await sendLearnerInviteEmail({
    to: recipient.email,
    rawToken: invite.rawToken,
    expiresAt: invite.expiresAt,
    recipientName: recipient.name,
    scopeLabel: recipient.scopeLabel,
    sentById: user.id,
  });

  await logAudit(
    user.id,
    AUDIT_ACTIONS.SEND_LEARNER_INVITE,
    studentId ? "Student" : "Household",
    studentId || householdId,
    { email: recipient.email, emailed: result.ok },
  );

  return result.ok
    ? {
        ok: true,
        message: translate("sent", { email: recipient.email }),
      }
    : { error: translate("failed") };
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

  const updated = await prisma.learnerAccount.updateMany({
    where: { id: accountId },
    data: { disabled },
  });
  if (updated.count === 0) {
    return { error: translate("missingAccount") };
  }
  const account = await prisma.learnerAccount.findUnique({
    where: { id: accountId },
    select: { email: true },
  });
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

  const email = await deleteLearnerAccount(accountId);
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
  );
  return { ok: true, message: translate("revoked") };
}
