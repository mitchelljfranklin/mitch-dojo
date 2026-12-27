"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { type Prisma } from "../../prisma/generated/prisma/client";

import { getClientIp } from "@/lib/client-ip";
import { getCurrentUser, requirePermission, signOut } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { rateLimit } from "@/lib/rate-limit";
import {
  findUserByEmail,
  hasLocalPassword,
  resetUserPassword,
} from "@/lib/db/users";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { prisma } from "@/lib/prisma";
import {
  profileDetailsSchema,
  profileNameSchema,
  profilePasswordSchema,
} from "@/lib/schemas/auth";

export type ProfileState = { ok: boolean; message: string } | undefined;

const PASSWORD_CHANGES_PER_MIN = 10;

// Display name + email only — no password required for a profile-only save.
// Local accounts may change their own email (then sign out so the session
// picks up the new address); SSO-managed emails stay read-only on the form
// and are never updated here.
export async function updateProfileAction(
  _previousState: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  await requirePermission(PERMISSIONS.PROFILE_VIEW);
  const translate = await getTranslations("Profile");
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, message: translate("notAuthenticated") };
  }

  const existing = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, passwordHash: true },
  });
  if (!existing) {
    return { ok: false, message: translate("accountNotFound") };
  }
  const localAccount = hasLocalPassword(existing.passwordHash);

  if (!localAccount) {
    const parsedName = profileNameSchema.safeParse({
      name: formData.get("name"),
    });
    if (!parsedName.success) {
      return { ok: false, message: translate("invalid") };
    }
    const updates: Prisma.UserUpdateInput = {};
    if (parsedName.data.name !== user.name) updates.name = parsedName.data.name;
    if (Object.keys(updates).length > 0) {
      await prisma.user.update({ where: { id: user.id }, data: updates });
      await logAudit(user.id, AUDIT_ACTIONS.UPDATE_PROFILE);
    }
    return { ok: true, message: translate("updated") };
  }

  const parsed = profileDetailsSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
  });
  if (!parsed.success) {
    return { ok: false, message: translate("invalid") };
  }

  const { name, email } = parsed.data;
  const updates: Prisma.UserUpdateInput = {};
  if (name !== user.name) updates.name = name;

  const nextEmail = email.toLowerCase();
  let emailChanged = false;
  if (nextEmail !== existing.email.toLowerCase()) {
    const duplicate = await findUserByEmail(nextEmail);
    if (duplicate && duplicate.id !== user.id) {
      return { ok: false, message: translate("emailTaken") };
    }
    updates.email = nextEmail;
    emailChanged = true;
  }

  if (Object.keys(updates).length > 0) {
    await prisma.user.update({ where: { id: user.id }, data: updates });
    await logAudit(user.id, AUDIT_ACTIONS.UPDATE_PROFILE);
  }

  // An email change signs out so the next sign-in uses the new address.
  if (emailChanged) {
    await signOut({ redirectTo: "/login?updated=1" });
  }

  return { ok: true, message: translate("updated") };
}

// Password change is fully independent from the profile save: it requires the
// current password, verifies it, and audits the change.
export async function changePasswordAction(
  _previousState: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  await requirePermission(PERMISSIONS.PROFILE_VIEW);
  const translate = await getTranslations("Profile");
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, message: translate("notAuthenticated") };
  }

  const requestHeaders = await headers();
  if (
    !rateLimit(
      "profile-password",
      getClientIp(requestHeaders),
      PASSWORD_CHANGES_PER_MIN,
    )
  ) {
    return { ok: false, message: translate("tooMany") };
  }

  const existing = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });
  if (!existing) {
    return { ok: false, message: translate("accountNotFound") };
  }
  if (!hasLocalPassword(existing.passwordHash)) {
    return { ok: false, message: translate("password.noLocal") };
  }

  const parsed = profilePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmNewPassword: formData.get("confirmNewPassword"),
  });
  if (!parsed.success) {
    return { ok: false, message: translate("invalid") };
  }

  if (
    !(await bcrypt.compare(parsed.data.currentPassword, existing.passwordHash))
  ) {
    return { ok: false, message: translate("currentIncorrect") };
  }

  await resetUserPassword(user.id, parsed.data.newPassword);
  await logAudit(user.id, AUDIT_ACTIONS.UPDATE_PROFILE, "User", user.id, {
    passwordChanged: true,
  });

  return { ok: true, message: translate("password.updated") };
}
