import { Prisma, type User } from "../../prisma/generated/prisma/client";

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

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function linkIdentity(
  userId: string,
  provider: SsoProviderKey,
  providerId: string,
): Promise<boolean> {
  try {
    await prisma.ssoIdentity.create({
      data: { userId, provider, providerId },
    });
    return true;
  } catch (error: unknown) {
    if (!isUniqueConstraintError(error)) throw error;
    const existing = await prisma.ssoIdentity.findUnique({
      where: { provider_providerId: { provider, providerId } },
      select: { userId: true },
    });
    return existing?.userId === userId;
  }
}

function fallbackName(email: string): string {
  return email.split("@")[0] ?? email;
}

async function findUserByNormalizedEmail(
  normalizedEmail: string,
): Promise<User | null> {
  const exact = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });
  if (exact) return exact;

  const rows = await prisma.$queryRaw<User[]>`
    SELECT "id", "email", "name", "passwordHash", "roleId", "disabled",
           "sessionVersion", "createdAt", "updatedAt"
    FROM "users"
    WHERE lower("email") = lower(${normalizedEmail})
    LIMIT 1
  `;
  return rows[0] ?? null;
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
 * Linking order: existing identity → email match → provision. Emails are
 * normalized to lowercase, legacy mixed-case rows are matched with an exact
 * lower(email) comparison, and concurrent first sign-ins either share the
 * winning identity or recover by linking to the concurrently created user.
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

  const normalizedEmail = email?.trim().toLowerCase() ?? "";
  if (!normalizedEmail) {
    return null;
  }

  // An unverified or unasserted email must never match an existing account
  // (or create a new one claiming it): a self-registered IdP identity could
  // otherwise sign in as an existing user.
  if (emailVerified !== true) {
    return null;
  }

  const byEmail = await findUserByNormalizedEmail(normalizedEmail);
  if (byEmail) {
    if (byEmail.disabled) {
      return null;
    }
    if (!(await linkIdentity(byEmail.id, provider, providerId))) {
      return null;
    }
    return byEmail;
  }

  const settings = await getSsoSettings();
  const roleId = await resolveProvisionRoleId(settings.autoProvisionRoleId);
  if (!roleId) {
    return null;
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          name: name || fallbackName(normalizedEmail),
          // Empty hash = passwordless: the credentials path can never match.
          passwordHash: "",
          roleId,
        },
      });
      await tx.ssoIdentity.create({
        data: { userId: user.id, provider, providerId },
      });
      return user;
    });
  } catch (error: unknown) {
    if (!isUniqueConstraintError(error)) throw error;
    const racedIdentity = await findSsoUserByIdentity(provider, providerId);
    if (racedIdentity) {
      return racedIdentity.user.disabled ? null : racedIdentity.user;
    }
    const racedUser = await findUserByNormalizedEmail(normalizedEmail);
    if (!racedUser || racedUser.disabled) {
      return null;
    }
    if (!(await linkIdentity(racedUser.id, provider, providerId))) {
      return null;
    }
    return racedUser;
  }
}

export async function hasLocalPassword(passwordHash: string): Promise<boolean> {
  return passwordHash.length > 0;
}
