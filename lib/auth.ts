import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import Google from "next-auth/providers/google";
import type { Provider } from "next-auth/providers";
import { redirect } from "next/navigation";

import "@/lib/env";
import { getClientIp } from "@/lib/client-ip";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { verifyUserCredentials } from "@/lib/db/users";
import {
  resolveSsoUser,
  toSsoProviderKey,
  type SsoProviderKey,
} from "@/lib/db/sso";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { credentialsSchema } from "@/lib/schemas/auth";
import {
  type Permission,
  hasPermission as permissionInList,
} from "@/lib/permissions";
import {
  consumeBreakGlassHash,
  getBreakGlassGrant,
  getOperationsSettings,
  getSsoSettings,
  getSsoSettingsWithSecrets,
} from "@/lib/settings";
import {
  countConfiguredSsoProviders,
  isSsoOnlyActive,
  shouldAllowLocalCredentials,
} from "@/lib/break-glass";
import { LOGIN_RATE_LIMITED_CODE } from "@/lib/auth-login-errors";
import { isCurrentSessionVersion, sessionMaxAgeSeconds } from "@/lib/session";
import { mapSsoProfileClaims, type SsoProfileClaims } from "@/lib/sso-profile";

class LoginRateLimitedSignin extends CredentialsSignin {
  code = LOGIN_RATE_LIMITED_CODE;
}

export async function getRolePermissions(
  roleId: string,
): Promise<{ name: string; permissions: string[] }> {
  const role = await prisma.role.findUnique({
    where: { id: roleId },
    select: { name: true, permissions: true },
  });
  return {
    name: role?.name ?? "",
    permissions: role?.permissions ?? [],
  };
}

// SSO profiles must satisfy the app's augmented User shape (roleId required);
// the real role is resolved server-side in the jwt callback, never trusted
// from the IdP. Google emits email_verified; generic OIDC only carries it when
// the provider includes the claim in its ID-token claims (Auth.js uses
// ID-token claims unless idToken is disabled); Entra ID never emits
// email_verified, so its optional xms_edov claim is the verified-email signal.
function providerProfile(provider: SsoProviderKey) {
  return (profile: SsoProfileClaims) => mapSsoProfileClaims(profile, provider);
}

// Builds the OAuth/OIDC provider list from DB-backed settings. A provider
// joins the list only when enabled AND fully configured (client id + stored
// secret); disabled providers expose no callback route.
export async function buildSsoProviders(): Promise<Provider[]> {
  const { settings, secrets } = await getSsoSettingsWithSecrets();
  const providers: Provider[] = [];

  if (settings.entraIdEnabled && settings.entraIdClientId && secrets.entraId) {
    providers.push(
      MicrosoftEntraID({
        clientId: settings.entraIdClientId,
        clientSecret: secrets.entraId,
        profile: providerProfile("entraId"),
      }),
    );
  }

  if (settings.googleEnabled && settings.googleClientId && secrets.google) {
    providers.push(
      Google({
        clientId: settings.googleClientId,
        clientSecret: secrets.google,
        profile: providerProfile("google"),
      }),
    );
  }

  if (
    settings.oidcEnabled &&
    settings.oidcIssuer &&
    settings.oidcClientId &&
    secrets.oidc
  ) {
    providers.push({
      id: "oidc",
      name: settings.oidcName || "SSO",
      type: "oidc",
      issuer: settings.oidcIssuer,
      clientId: settings.oidcClientId,
      clientSecret: secrets.oidc,
      profile: providerProfile("oidc"),
    });
  }

  return providers;
}

export const { handlers, auth, signIn, signOut } = NextAuth(async () => {
  const { sessionTimeoutMinutes } = await getOperationsSettings();
  return {
    // Defaults true (AUTH_URL is derived from APP_URL, so it is normally
    // safe); set AUTH_TRUST_HOST=false to reject Host-header-derived URLs in
    // setups that terminate TLS in a way that rewrites Host.
    trustHost: process.env.AUTH_TRUST_HOST !== "false",
    session: {
      strategy: "jwt",
      maxAge: sessionMaxAgeSeconds(sessionTimeoutMinutes),
    },
    pages: { signIn: "/login" },
    providers: [
      Credentials({
        credentials: {
          email: { label: "Email", type: "email" },
          password: { label: "Password", type: "password" },
        },
        authorize: async (rawCredentials, request) => {
          const clientIp = request?.headers
            ? getClientIp(request.headers)
            : "unknown";
          // Honour the same admin-configured login throttle as the login form,
          // so the direct-callback path can't be used to bypass it. Same
          // bucket ("login") — two namespaces would double the budget.
          const { loginRateLimitPerMin } = await getOperationsSettings();
          if (!rateLimit("login", clientIp, loginRateLimitPerMin)) {
            throw new LoginRateLimitedSignin();
          }

          const parsed = credentialsSchema.safeParse(rawCredentials);
          if (!parsed.success) {
            return null;
          }

          // SSO-only enforcement: hiding the form is not enough — the raw
          // credentials callback must reject local sign-in too. A valid
          // break-glass grant (minted by a recovery URL and bound to the active
          // key revision) is the only way through; anti-lock-out keeps local
          // auth when no provider is actually usable.
          const ssoSettings = await getSsoSettings();
          const providerCount = countConfiguredSsoProviders(ssoSettings);
          const ssoOnlyActive = isSsoOnlyActive(
            ssoSettings.disableLocalAuth,
            providerCount,
          );
          const breakGlassKeyHash = ssoOnlyActive
            ? await getBreakGlassGrant()
            : null;
          if (
            !shouldAllowLocalCredentials(
              ssoSettings.disableLocalAuth,
              providerCount,
              breakGlassKeyHash !== null,
            )
          ) {
            return null;
          }

          const user = await verifyUserCredentials(
            parsed.data.email,
            parsed.data.password,
          );
          if (!user || user.disabled) {
            return null;
          }

          // A successful SSO-only local sign-in atomically consumes the
          // recovery URL and closes its grant; failed attempts leave the URL
          // active for another try. If rotation or a concurrent sign-in won
          // the race, reject rather than reuse a stale grant.
          if (breakGlassKeyHash) {
            const consumed = await consumeBreakGlassHash(breakGlassKeyHash);
            if (!consumed) {
              return null;
            }
          }

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            roleId: user.roleId,
            sessionVersion: user.sessionVersion,
          };
        },
      }),
      ...(await buildSsoProviders()),
    ],
    callbacks: {
      // Domain restriction runs before any account linking happens.
      signIn: async ({ user, account }) => {
        if (!account || account.provider === "credentials") {
          return true;
        }
        const { allowedDomain } = await getSsoSettings();
        if (!allowedDomain) {
          return true;
        }
        const email = user.email ?? "";
        return email.toLowerCase().endsWith(`@${allowedDomain.toLowerCase()}`);
      },

      jwt: async ({ token, user, account }) => {
        if (account && account.provider !== "credentials") {
          const providerKey = toSsoProviderKey(account.provider);
          if (!providerKey || !account.providerAccountId) {
            return null;
          }
          const ssoUser = await resolveSsoUser({
            provider: providerKey,
            providerId: account.providerAccountId,
            email: user?.email,
            name: user?.name,
            emailVerified: (user as { emailVerified?: boolean } | undefined)
              ?.emailVerified,
          });
          if (!ssoUser) {
            return null;
          }
          token.id = ssoUser.id;
          token.roleId = ssoUser.roleId;
          token.sessionVersion = ssoUser.sessionVersion;
          await logAudit(ssoUser.id, AUDIT_ACTIONS.LOGIN);
          return token;
        }

        if (user?.id) {
          token.id = user.id;
          token.roleId = user.roleId;
          token.sessionVersion = user.sessionVersion;
          await logAudit(user.id, AUDIT_ACTIONS.LOGIN);
        }

        return token;
      },

      session: async ({ session, token }) => {
        if (typeof token.id === "string") {
          session.user.id = token.id;

          const dbUser = await prisma.user.findUnique({
            where: { id: token.id },
            select: {
              disabled: true,
              roleId: true,
              sessionVersion: true,
            },
          });

          if (
            !dbUser ||
            dbUser.disabled ||
            !isCurrentSessionVersion(
              token.sessionVersion,
              dbUser.sessionVersion,
            )
          ) {
            session.user.roleId = "";
            session.user.roleName = "";
            session.user.permissions = [];
            return session;
          }

          token.roleId = dbUser.roleId;
        }

        if (typeof token.roleId === "string" && token.roleId.length > 0) {
          const role = await getRolePermissions(token.roleId);
          session.user.roleId = token.roleId;
          session.user.roleName = role.name;
          session.user.permissions = role.permissions;
        } else {
          session.user.roleId = "";
          session.user.roleName = "";
          session.user.permissions = [];
        }

        return session;
      },
    },
  };
});

export async function getCurrentUser() {
  const session = await auth();
  const user = session?.user;
  if (!user) {
    return null;
  }
  // The session callback zeroes roleId for a disabled or deleted account.
  // Treat that as unauthenticated so a stale JWT can't keep rendering the
  // app shell (layout, dashboard) after the account is gone.
  if (typeof user.id === "string" && !user.roleId) {
    return null;
  }
  return user;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function hasPermission(permission: Permission): Promise<boolean> {
  const user = await getCurrentUser();
  return user ? permissionInList(user.permissions, permission) : false;
}

export async function requirePermission(permission: Permission) {
  const user = await requireUser();
  if (!permissionInList(user.permissions, permission)) {
    redirect("/dashboard");
  }
  return user;
}

export async function requireAnyPermission(permissions: Permission[]) {
  const user = await requireUser();
  const allowed = permissions.some((permission) =>
    permissionInList(user.permissions, permission),
  );
  if (!allowed) {
    redirect("/dashboard");
  }
  return user;
}
