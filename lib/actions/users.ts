"use server";

import { getTranslations } from "next-intl/server";

import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  changeUserRoleGuarded,
  createUserGuarded,
  deleteUserGuarded,
  getUserAuthInfo,
  resetUserPasswordGuarded,
  setUserDisabledGuarded,
} from "@/lib/db/users";
import { getRole } from "@/lib/db/roles";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getField } from "@/lib/utils";
import {
  changeUserRoleSchema,
  resetUserPasswordSchema,
  toggleUserSchema,
  userCreateSchema,
  userIdSchema,
} from "@/lib/schemas/auth";
import { Prisma } from "../../prisma/generated/prisma/client";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export type UserActionState = { ok: boolean; message: string } | undefined;

export async function addUserAction(
  previousState: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requirePermission(PERMISSIONS.USERS_MANAGE);
  const translate = await getTranslations("Admin.users.errors");

  const parsed = userCreateSchema.safeParse({
    name: getField(formData, "name"),
    email: getField(formData, "email"),
    password: getField(formData, "password"),
    roleId: getField(formData, "roleId"),
  });
  if (!parsed.success) {
    return { ok: false, message: translate("invalid") };
  }

  let outcome: Awaited<ReturnType<typeof createUserGuarded>>;
  try {
    outcome = await createUserGuarded({
      ...parsed.data,
      actorPermissions: actor.permissions,
    });
  } catch (error: unknown) {
    if (isUniqueConstraintError(error)) {
      return { ok: false, message: translate("emailExists") };
    }
    console.error(
      `[users] failed to create user ${parsed.data.email}:`,
      error instanceof Error ? error.message : String(error),
    );
    return { ok: false, message: translate("createFailed") };
  }
  if (!outcome.ok) {
    return {
      ok: false,
      message: translate(
        outcome.reason === "role_not_found"
          ? "roleMissing"
          : "permissionDenied",
      ),
    };
  }
  const created = outcome.user;

  await logAudit(actor.id, AUDIT_ACTIONS.CREATE_USER, "User", created.id, {
    name: created.name,
    email: created.email,
  });

  // Result is consumed by useActionState in a modal; the client refreshes via
  // useActionFeedback rather than revalidating the current route.
  return { ok: true, message: translate("created") };
}

export async function toggleUserAction(
  _previousState: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requirePermission(PERMISSIONS.USERS_MANAGE);
  const translate = await getTranslations("Admin.users.errors");

  const parsed = toggleUserSchema.safeParse({
    userId: getField(formData, "userId"),
    disabled: getField(formData, "disabled"),
  });
  if (!parsed.success) {
    return { ok: false, message: translate("invalid") };
  }
  const disabled = parsed.data.disabled === "true";

  const result = await setUserDisabledGuarded({
    userId: parsed.data.userId,
    disabled,
    actorId: actor.id,
    actorPermissions: actor.permissions,
    adminPermission: PERMISSIONS.SETTINGS_MANAGE,
  });
  if (!result.ok) {
    const key =
      result.reason === "not_found"
        ? "userMissing"
        : result.reason === "self"
          ? "selfAction"
          : result.reason === "forbidden"
            ? "permissionDenied"
            : "lastAdmin";
    return { ok: false, message: translate(key) };
  }

  await logAudit(
    actor.id,
    disabled ? AUDIT_ACTIONS.DISABLE_USER : AUDIT_ACTIONS.ENABLE_USER,
    "User",
    parsed.data.userId,
  );
  return {
    ok: true,
    message: translate(disabled ? "disabled" : "enabled"),
  };
}

export async function changeRoleAction(
  _previousState: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requirePermission(PERMISSIONS.USERS_MANAGE);
  const translate = await getTranslations("Admin.users.errors");

  const parsed = changeUserRoleSchema.safeParse({
    userId: getField(formData, "userId"),
    roleId: getField(formData, "roleId"),
  });
  if (!parsed.success) {
    return { ok: false, message: translate("invalid") };
  }

  const role = await getRole(parsed.data.roleId);
  if (!role) {
    return { ok: false, message: translate("roleMissing") };
  }

  const result = await changeUserRoleGuarded({
    userId: parsed.data.userId,
    roleId: parsed.data.roleId,
    actorPermissions: actor.permissions,
    adminPermission: PERMISSIONS.SETTINGS_MANAGE,
  });
  if (!result.ok) {
    const key =
      result.reason === "not_found"
        ? "userMissing"
        : result.reason === "role_not_found"
          ? "roleMissing"
          : result.reason === "last_admin"
            ? "lastAdmin"
            : result.reason === "forbidden"
              ? "permissionDenied"
              : "invalid";
    return { ok: false, message: translate(key) };
  }

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.CHANGE_ROLE,
    "User",
    parsed.data.userId,
    {
      newRoleId: parsed.data.roleId,
      newRole: role.name,
    },
  );
  return { ok: true, message: translate("roleChanged") };
}

export async function deleteUserAction(
  _previousState: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requirePermission(PERMISSIONS.USERS_MANAGE);
  const translate = await getTranslations("Admin.users.errors");

  const parsed = userIdSchema.safeParse({
    userId: getField(formData, "userId"),
  });
  if (!parsed.success) {
    return { ok: false, message: translate("invalid") };
  }

  const result = await deleteUserGuarded({
    userId: parsed.data.userId,
    actorId: actor.id,
    actorPermissions: actor.permissions,
    adminPermission: PERMISSIONS.SETTINGS_MANAGE,
  });
  if (!result.ok) {
    const key =
      result.reason === "not_found"
        ? "userMissing"
        : result.reason === "self"
          ? "selfAction"
          : result.reason === "forbidden"
            ? "permissionDenied"
            : "lastAdmin";
    return { ok: false, message: translate(key) };
  }

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.DELETE_USER,
    "User",
    parsed.data.userId,
    {
      email: result.email,
    },
  );
  return { ok: true, message: translate("deleted") };
}

export async function resetPasswordAction(
  _previousState: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requirePermission(PERMISSIONS.USERS_MANAGE);
  const translate = await getTranslations("Admin.users.errors");

  const parsed = resetUserPasswordSchema.safeParse({
    userId: getField(formData, "userId"),
    password: getField(formData, "password"),
  });
  if (!parsed.success) {
    const passwordIssue = parsed.error.issues.some(
      (issue) => issue.path[0] === "password",
    );
    return {
      ok: false,
      message: translate(passwordIssue ? "passwordTooShort" : "invalid"),
    };
  }

  // SSO-only accounts have no local password to reset — their sign-in is
  // the IdP's responsibility. Refuse rather than silently creating one.
  const target = await getUserAuthInfo(parsed.data.userId);
  if (!target) {
    return { ok: false, message: translate("userMissing") };
  }
  if (!target.hasLocalPassword) {
    return { ok: false, message: translate("ssoNoPassword") };
  }

  try {
    const result = await resetUserPasswordGuarded({
      userId: parsed.data.userId,
      password: parsed.data.password,
      actorPermissions: actor.permissions,
    });
    if (!result.ok) {
      return {
        ok: false,
        message: translate(
          result.reason === "not_found" ? "userMissing" : "permissionDenied",
        ),
      };
    }
  } catch {
    return { ok: false, message: translate("updateFailed") };
  }

  await logAudit(
    actor.id,
    AUDIT_ACTIONS.RESET_PASSWORD,
    "User",
    parsed.data.userId,
  );
  return { ok: true, message: translate("passwordReset") };
}
