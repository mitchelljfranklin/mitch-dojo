"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { getTranslations } from "next-intl/server";

import { signIn, signOut, getLearnerSession } from "@/lib/learner-auth";
import { getClientIp } from "@/lib/client-ip";
import { rateLimit } from "@/lib/rate-limit";
import { getSsoSettings, isLearningEnabled } from "@/lib/settings";
import {
  isEntraIdConfigured,
  isGoogleConfigured,
  isOidcConfigured,
} from "@/lib/break-glass";
import { logSystemAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { parseLearnerNext } from "@/lib/learning/next";
import { LEARNING_LAST_PAGE_COOKIE } from "@/lib/learning/resume";
import { PORTAL_TOKEN_COOKIE } from "@/lib/portal-cookie";
import {
  acceptLearnerInvite,
  acceptLearnerInviteWithNewAccount,
  createLearnerMagicToken,
  createLearnerResetToken,
  consumeLearnerResetToken,
  findLearnerAccountByEmail,
  findLearnerInviteByToken,
  getLearnerAccountById,
  setLearnerPassword,
  verifyLearnerCredentials,
  LEARNER_MAGIC_LINK_TTL_MINUTES,
  LEARNER_PASSWORD_RESET_TTL_MINUTES,
} from "@/lib/db/learners";
import {
  sendLearnerMagicLinkEmail,
  sendLearnerPasswordResetEmail,
} from "@/lib/email/learner";
import {
  learnerInviteAcceptSchema,
  learnerLoginSchema,
  learnerForgotPasswordSchema,
  learnerResetPasswordSchema,
  learnerChangePasswordSchema,
  learnerMagicTokenSchema,
} from "@/lib/schemas/learner-auth";

export type LearnerAuthState =
  { error: string } | { ok: true; message: string } | undefined;

function safeNext(value: FormDataEntryValue | null): string {
  return parseLearnerNext(value) ?? "/learn";
}

async function clearPortalTokenCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(PORTAL_TOKEN_COOKIE);
}

export async function learnerLoginAction(
  _previousState: LearnerAuthState,
  formData: FormData,
): Promise<LearnerAuthState> {
  const translate = await getTranslations("Learner.login");
  const clientIp = getClientIp(await headers());
  if (!rateLimit("learner-login-form", clientIp, 10)) {
    return { error: translate("tooMany") };
  }

  const parsed = learnerLoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: translate("invalid") };
  }

  await clearPortalTokenCookie();
  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: safeNext(formData.get("next")),
    });
    return undefined;
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: translate("invalid") };
    }
    throw error;
  }
}

const SSO_PROVIDER_IDS = ["microsoft-entra-id", "google", "oidc"];

export async function learnerSsoSignInAction(
  formData: FormData,
): Promise<void> {
  const providerId = String(formData.get("provider") ?? "");
  if (!SSO_PROVIDER_IDS.includes(providerId)) return;

  const settings = await getSsoSettings();
  const enabled = [
    isEntraIdConfigured(settings) ? "microsoft-entra-id" : null,
    isGoogleConfigured(settings) ? "google" : null,
    isOidcConfigured(settings) ? "oidc" : null,
  ].filter((id): id is string => id !== null);
  if (!enabled.includes(providerId)) return;

  await clearPortalTokenCookie();
  await signIn(providerId, {
    redirectTo: safeNext(formData.get("next")),
  });
}

export async function requestLearnerMagicLinkAction(
  _previousState: LearnerAuthState,
  formData: FormData,
): Promise<LearnerAuthState> {
  const translate = await getTranslations("Learner.login");
  const clientIp = getClientIp(await headers());
  if (!rateLimit("learner-magic-request", clientIp, 5)) {
    return { error: translate("tooMany") };
  }

  const parsed = learnerForgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });
  if (!parsed.success) {
    return { error: translate("invalidEmail") };
  }

  const next = parseLearnerNext(formData.get("next")) ?? undefined;
  const account = await findLearnerAccountByEmail(parsed.data.email);
  if (account && !account.disabled) {
    const token = await createLearnerMagicToken(account.id);
    await sendLearnerMagicLinkEmail({
      to: account.email,
      rawToken: token.rawToken,
      minutes: LEARNER_MAGIC_LINK_TTL_MINUTES,
      next,
    });
  }

  // Always the same response so the form cannot enumerate accounts.
  return { ok: true, message: translate("magicSent") };
}

export async function learnerMagicSignInAction(
  formData: FormData,
): Promise<void> {
  const parsed = learnerMagicTokenSchema.safeParse({
    token: formData.get("token"),
  });
  const errorHref = (await isLearningEnabled())
    ? "/learn/login?error=magic"
    : "/portal/sign-in?error=magic";
  if (!parsed.success) {
    redirect(errorHref);
  }

  await clearPortalTokenCookie();
  try {
    await signIn("magic", {
      token: parsed.data.token,
      redirectTo: safeNext(formData.get("next")),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(errorHref);
    }
    throw error;
  }
}

export async function acceptLearnerInviteAction(
  _previousState: LearnerAuthState,
  formData: FormData,
): Promise<LearnerAuthState> {
  const translate = await getTranslations("Learner.invite");
  const clientIp = getClientIp(await headers());
  if (!rateLimit("learner-invite-accept", clientIp, 10)) {
    return { error: translate("tooMany") };
  }

  const rawToken = String(formData.get("token") ?? "");
  const invite = await findLearnerInviteByToken(rawToken);
  if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
    return { error: translate("expired") };
  }

  const session = await getLearnerSession();
  if (session) {
    if (session.email.toLowerCase() !== invite.email.toLowerCase()) {
      return { error: translate("wrongAccount") };
    }
    const accepted = await acceptLearnerInvite(rawToken, session.accountId);
    if (!accepted) return { error: translate("failed") };
    await logSystemAudit(
      AUDIT_ACTIONS.ACCEPT_LEARNER_INVITE,
      "LearnerInvite",
      invite.id,
      { accountId: session.accountId, email: invite.email },
    ).catch(() => undefined);
    redirect((await isLearningEnabled()) ? "/learn" : "/portal");
  }

  const existing = await findLearnerAccountByEmail(invite.email);
  if (existing) {
    return { error: translate("accountExists") };
  }

  const parsed = learnerInviteAcceptSchema.safeParse({
    name: formData.get("name"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return { error: translate("invalidPassword") };
  }

  const accepted = await acceptLearnerInviteWithNewAccount({
    rawToken,
    name: parsed.data.name || invite.name,
    password: parsed.data.password,
  });
  if (accepted.outcome !== "accepted") {
    return {
      error: translate(
        accepted.outcome === "account_exists" ? "accountExists" : "expired",
      ),
    };
  }
  const account = accepted.account;
  await logSystemAudit(
    AUDIT_ACTIONS.ACCEPT_LEARNER_INVITE,
    "LearnerInvite",
    invite.id,
    { accountId: account.id, email: invite.email },
  ).catch(() => undefined);

  const learningEnabled = await isLearningEnabled();
  await clearPortalTokenCookie();
  try {
    await signIn("credentials", {
      email: account.email,
      password: parsed.data.password,
      redirectTo: learningEnabled ? "/learn" : "/portal",
    });
    return undefined;
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(
        learningEnabled
          ? "/learn/login?invited=1"
          : "/portal/sign-in?invited=1",
      );
    }
    throw error;
  }
}

export async function requestLearnerPasswordResetAction(
  _previousState: LearnerAuthState,
  formData: FormData,
): Promise<LearnerAuthState> {
  const translate = await getTranslations("Learner.forgot");
  const clientIp = getClientIp(await headers());
  if (!rateLimit("learner-reset-request", clientIp, 3)) {
    return { error: translate("tooMany") };
  }

  const parsed = learnerForgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });
  if (!parsed.success) {
    return { error: translate("invalidEmail") };
  }

  const account = await findLearnerAccountByEmail(parsed.data.email);
  if (account && !account.disabled) {
    const token = await createLearnerResetToken(account.id);
    await sendLearnerPasswordResetEmail({
      to: account.email,
      rawToken: token.rawToken,
      minutes: LEARNER_PASSWORD_RESET_TTL_MINUTES,
    });
  }

  return { ok: true, message: translate("sent") };
}

export async function resetLearnerPasswordAction(
  _previousState: LearnerAuthState,
  formData: FormData,
): Promise<LearnerAuthState> {
  const translate = await getTranslations("Learner.reset");
  const clientIp = getClientIp(await headers());
  if (!rateLimit("learner-reset", clientIp, 5)) {
    return { error: translate("tooMany") };
  }

  const parsed = learnerResetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return { error: translate("invalidPassword") };
  }

  const account = await consumeLearnerResetToken(parsed.data.token);
  if (!account || account.disabled) {
    return { error: translate("expired") };
  }

  await setLearnerPassword(account.id, parsed.data.password);
  await logSystemAudit(
    AUDIT_ACTIONS.RESET_LEARNER_PASSWORD,
    "LearnerAccount",
    account.id,
    { email: account.email },
  ).catch(() => undefined);
  redirect(
    (await isLearningEnabled())
      ? "/learn/login?reset=1"
      : "/portal/sign-in?reset=1",
  );
}

export async function changeLearnerPasswordAction(
  _previousState: LearnerAuthState,
  formData: FormData,
): Promise<LearnerAuthState> {
  const translate = await getTranslations("Learner.account");
  const clientIp = getClientIp(await headers());
  if (!rateLimit("learner-password-change", clientIp, 10)) {
    return { error: translate("tooMany") };
  }

  const session = await getLearnerSession();
  if (!session) {
    return { error: translate("signedOut") };
  }

  const parsed = learnerChangePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return { error: translate("invalidPassword") };
  }

  const account = await getLearnerAccountById(session.accountId);
  if (!account) {
    return { error: translate("signedOut") };
  }
  if (account.passwordHash) {
    const verified = await verifyLearnerCredentials(
      session.email,
      parsed.data.currentPassword,
    );
    if (!verified || verified.id !== session.accountId) {
      return { error: translate("wrongPassword") };
    }
  }

  await setLearnerPassword(account.id, parsed.data.newPassword);
  await logSystemAudit(
    AUDIT_ACTIONS.CHANGE_LEARNER_PASSWORD,
    "LearnerAccount",
    account.id,
    { email: account.email },
  ).catch(() => undefined);
  redirect(
    (await isLearningEnabled())
      ? "/learn/login?reset=1"
      : "/portal/sign-in?reset=1",
  );
}

export async function learnerSignOutAction(formData?: FormData): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(LEARNING_LAST_PAGE_COOKIE, "", {
    path: "/learn",
    maxAge: 0,
  });
  cookieStore.delete(PORTAL_TOKEN_COOKIE);
  await signOut({ redirect: false }).catch(() => undefined);
  const learningEnabled = await isLearningEnabled();
  const rawNext = formData?.get("next");
  if (rawNext === "/portal/sign-in") {
    redirect("/portal/sign-in");
  }
  const safeNext = parseLearnerNext(rawNext);
  const loginHref =
    !learningEnabled || safeNext?.startsWith("/portal")
      ? "/portal/sign-in"
      : "/learn/login";
  const destination = safeNext
    ? `${loginHref}?next=${encodeURIComponent(safeNext)}`
    : loginHref;
  redirect(destination);
}
