"use server";

import { AuthError } from "next-auth";
import { getTranslations } from "next-intl/server";

import { signIn } from "@/lib/auth";
import { LOGIN_RATE_LIMITED_CODE } from "@/lib/auth-login-errors";
import { getSsoSettings } from "@/lib/settings";
import {
  isEntraIdConfigured,
  isGoogleConfigured,
  isOidcConfigured,
} from "@/lib/break-glass";

export type LoginState = { error: string } | undefined;

export async function authenticate(
  previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const translate = await getTranslations("Auth.login");

  try {
    // The credentials authorize callback owns the login rate-limit check so
    // this form action and direct Auth.js callback posts share one budget.
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: "/dashboard",
    });
    return undefined;
  } catch (error) {
    if (error instanceof AuthError) {
      const code =
        "code" in error && typeof error.code === "string"
          ? error.code
          : undefined;
      return {
        error:
          code === LOGIN_RATE_LIMITED_CODE
            ? translate("tooMany")
            : translate("invalid"),
      };
    }
    throw error;
  }
}

const SSO_ACTION_PROVIDER_IDS = ["microsoft-entra-id", "google", "oidc"];

// Starts an SSO sign-in. The provider is re-validated against the current
// settings so a forged form can't target an arbitrary provider id.
export async function ssoSignInAction(formData: FormData): Promise<void> {
  const providerId = String(formData.get("provider") ?? "");
  if (!SSO_ACTION_PROVIDER_IDS.includes(providerId)) {
    return;
  }

  const settings = await getSsoSettings();
  const enabled = [
    isEntraIdConfigured(settings) ? "microsoft-entra-id" : null,
    isGoogleConfigured(settings) ? "google" : null,
    isOidcConfigured(settings) ? "oidc" : null,
  ].filter((id): id is string => id !== null);

  if (!enabled.includes(providerId)) {
    return;
  }

  await signIn(providerId, { redirectTo: "/dashboard" });
}
