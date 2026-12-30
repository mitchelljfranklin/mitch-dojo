import { prisma } from "@/lib/prisma";
import { getSsoSettings } from "@/lib/settings";

// Canonical provider keys stored in SsoIdentity.provider — decoupled from
// Auth.js provider ids so renaming a provider package never orphans rows.
export const SSO_PROVIDERS = ["entraId", "google", "oidc"] as const;

export type SsoProviderKey = (typeof SSO_PROVIDERS)[number];

// Auth.js provider id → canonical key.
const AUTH_PROVIDER_MAP: Record<string, SsoProviderKey> = {
  "microsoft-entra-id": "entraId",
  google: "google",
  oidc: "oidc",
};

export function toSsoProviderKey(authProvider: string): SsoProviderKey | null {
  return AUTH_PROVIDER_MAP[authProvider] ?? null;
}

export async function findSsoUserByIdentity(
  provider: SsoProviderKey,
  providerId: string,
) {
  return prisma.ssoIdentity.findUnique({
    where: { provider_providerId: { provider, providerId } },
    include: { user: true },
  });
}

async function linkIdentity(
  userId: string,
  provider: SsoProviderKey,
  providerId: string,
) {
  await prisma.ssoIdentity.create({
    data: { userId, provider, providerId },
  });
}

function fallbackName(email: string): string {
  return email.split("@")[0] ?? email;
}

async function resolveProvisionRoleId(
  autoProvisionRoleId: string,
): Promise<string | null> {
  const configuredRoleId = autoProvisionRoleId.trim();
  // Empty means "no provisioning (existing accounts only)" — never fall back
  // to a default role here.
  if (configuredRoleId.length === 0) {
    return null;
  }

  const role = await prisma.role.findUnique({
    where: { id: configuredRoleId },
  });
  if (role) {
    return role.id;
  }
  // A configured role that was deleted degrades to the seeded read-only role
  // (least privilege) rather than blocking every new sign-in.
  const viewer = await prisma.role.findFirst({ where: { name: "Viewer" } });
  return viewer?.id ?? null;
}

export type SsoSignIn = {
  provider: SsoProviderKey;
  providerId: string;
  email: string | null | undefined;
  name: string | null | undefined;
  // From the IdP's `email_verified` claim. Only an explicit `true` vouches for
  // the address — a missing or false claim refuses email-based account
  // linking/provisioning to prevent takeover of an existing account.
  emailVerified?: boolean;
};

/**
 * Resolves an SSO sign-in to a local user, creating the account on first
 * sign-in (just-in-time provisioning). Returns null when sign-in must be
 * denied: unknown provider key, disabled user, missing email, an email the
 * IdP reports as unverified, or no valid role available for provisioning.
 *
 * Linking order: existing identity → email match → provision. The upsert
 * makes concurrent first sign-ins race-safe (both link to one account).
 */
export async function resolveSsoUser({
  provider,
  providerId,
  email,
  name,
  emailVerified,
}: SsoSignIn) {
  if (!SSO_PROVIDERS.includes(provider)) {
    return null;
  }

  const existing = await findSsoUserByIdentity(provider, providerId);
  if (existing) {
    return existing.user.disabled ? null : existing.user;
  }

  if (!email) {
    return null;
  }

  // An unverified or unasserted email must never match an existing account
  // (or create a new one claiming it): a self-registered IdP identity could
  // otherwise sign in as an existing user.
  if (emailVerified !== true) {
    return null;
  }

  const byEmail = await prisma.user.findUnique({ where: { email } });
  if (byEmail) {
    if (byEmail.disabled) {
      return null;
    }
    await linkIdentity(byEmail.id, provider, providerId);
    return byEmail;
  }

  const settings = await getSsoSettings();
  const roleId = await resolveProvisionRoleId(settings.autoProvisionRoleId);
  if (!roleId) {
    return null;
  }

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      name: name || fallbackName(email),
      // Empty hash = passwordless: the credentials path can never match.
      passwordHash: "",
      roleId,
    },
  });
  await linkIdentity(user.id, provider, providerId);
  return user;
}

export async function hasLocalPassword(passwordHash: string): Promise<boolean> {
  return passwordHash.length > 0;
}
