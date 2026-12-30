import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { linkIdentity, resolveSsoUser } from "@/lib/db/sso";
import { getSsoSettings, updateSsoSettings } from "@/lib/settings";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

const emails: string[] = [];

async function makeUser(email: string, roleId: string): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email,
      name: `Sso ${suffix}`,
      passwordHash: "x".repeat(20),
      roleId,
    },
    select: { id: true },
  });
  emails.push(email);
  return user.id;
}

let roleId: string;
let originalAutoProvisionRoleId = "";

beforeAll(async () => {
  if (!hasTestDatabase) return;
  // The provisioning fallback looks up a role named "Viewer"; ensure one
  // exists (the test database is normally seeded with system roles).
  const role = await prisma.role.upsert({
    where: { name: "Viewer" },
    update: {},
    create: { name: "Viewer", permissions: [] },
  });
  roleId = role.id;
  originalAutoProvisionRoleId = (await getSsoSettings()).autoProvisionRoleId;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await updateSsoSettings({
    autoProvisionRoleId: originalAutoProvisionRoleId,
  });
  if (emails.length > 0) {
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
  }
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("resolveSsoUser email verification", () => {
  it("refuses to link an unverified email to an existing account", async () => {
    const email = `sso-unverified-${suffix}@example.com`;
    const existingId = await makeUser(email, roleId);

    const result = await resolveSsoUser({
      provider: "google",
      providerId: `p-unverified-${suffix}`,
      email,
      name: "Impostor",
      emailVerified: false,
    });

    expect(result).toBeNull();
    // No identity was linked to the existing account.
    const links = await prisma.ssoIdentity.count({
      where: { userId: existingId },
    });
    expect(links).toBe(0);
  });

  it("links a verified email to the existing account", async () => {
    const email = `sso-verified-${suffix}@example.com`;
    const existingId = await makeUser(email, roleId);

    const result = await resolveSsoUser({
      provider: "google",
      providerId: `p-verified-${suffix}`,
      email,
      name: "Owner",
      emailVerified: true,
    });

    expect(result?.id).toBe(existingId);
    const links = await prisma.ssoIdentity.count({
      where: { userId: existingId },
    });
    expect(links).toBe(1);
  });

  it("refuses to provision an account from an unverified email", async () => {
    const email = `sso-provision-unverified-${suffix}@example.com`;

    const result = await resolveSsoUser({
      provider: "google",
      providerId: `p-prov-unverified-${suffix}`,
      email,
      name: "Newcomer",
      emailVerified: false,
    });

    expect(result).toBeNull();
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it("refuses email linking and provisioning when email_verified is omitted", async () => {
    const existingEmail = `sso-missing-link-${suffix}@example.com`;
    const existingId = await makeUser(existingEmail, roleId);

    const linked = await resolveSsoUser({
      provider: "google",
      providerId: `p-missing-link-${suffix}`,
      email: existingEmail,
      name: "Impostor",
    });

    expect(linked).toBeNull();
    expect(
      await prisma.ssoIdentity.count({ where: { userId: existingId } }),
    ).toBe(0);

    const newEmail = `sso-missing-provision-${suffix}@example.com`;
    const provisioned = await resolveSsoUser({
      provider: "google",
      providerId: `p-missing-provision-${suffix}`,
      email: newEmail,
      name: "Newcomer",
    });

    expect(provisioned).toBeNull();
    expect(await prisma.user.count({ where: { email: newEmail } })).toBe(0);
  });

  it("signs in an already-linked identity when email_verified is omitted", async () => {
    const email = `sso-linked-missing-claim-${suffix}@example.com`;
    const existingId = await makeUser(email, roleId);
    await prisma.ssoIdentity.create({
      data: {
        userId: existingId,
        provider: "google",
        providerId: `p-linked-${suffix}`,
      },
    });

    const result = await resolveSsoUser({
      provider: "google",
      providerId: `p-linked-${suffix}`,
      email,
      name: "Owner",
    });

    expect(result?.id).toBe(existingId);
  });

  it("refuses to auto-provision when no default role is selected", async () => {
    await updateSsoSettings({ autoProvisionRoleId: "" });
    const email = `sso-provision-disabled-${suffix}@example.com`;

    const result = await resolveSsoUser({
      provider: "google",
      providerId: `p-prov-disabled-${suffix}`,
      email,
      name: "Newcomer",
      emailVerified: true,
    });

    expect(result).toBeNull();
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it("falls back to Viewer when the configured default role no longer exists", async () => {
    await updateSsoSettings({
      autoProvisionRoleId: `missing-role-${suffix}`,
    });
    const email = `sso-provision-fallback-${suffix}@example.com`;
    emails.push(email);

    const result = await resolveSsoUser({
      provider: "google",
      providerId: `p-prov-fallback-${suffix}`,
      email,
      name: "Newcomer",
      emailVerified: true,
    });

    expect(result?.roleId).toBe(roleId);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it("matches SSO emails case-insensitively and finds legacy mixed-case users", async () => {
    const email = `sso-case-link-${suffix}@example.com`;
    const existingId = await makeUser(email, roleId);

    const linked = await resolveSsoUser({
      provider: "google",
      providerId: `p-case-link-${suffix}`,
      email: `SSO-Case-Link-${suffix}@Example.COM`,
      name: "Owner",
      emailVerified: true,
    });

    expect(linked?.id).toBe(existingId);
    expect(
      await prisma.ssoIdentity.count({ where: { userId: existingId } }),
    ).toBe(1);

    const legacyEmail = `Sso-Legacy-${suffix}@Example.COM`;
    const legacyId = await makeUser(legacyEmail, roleId);
    const legacyLinked = await resolveSsoUser({
      provider: "google",
      providerId: `p-legacy-${suffix}`,
      email: legacyEmail.toLowerCase(),
      name: "Legacy Owner",
      emailVerified: true,
    });
    expect(legacyLinked?.id).toBe(legacyId);
  });

  it("does not let LIKE wildcards match another account, but matches literal legacy punctuation", async () => {
    await updateSsoSettings({ autoProvisionRoleId: "" });
    const dotEmail = `wild.dot-${suffix}@example.com`;
    const dotId = await makeUser(dotEmail, roleId);
    const underscoreAttempt = await resolveSsoUser({
      provider: "google",
      providerId: `p-wild-underscore-${suffix}`,
      email: `wild_dot-${suffix}@example.com`,
      name: "Impostor",
      emailVerified: true,
    });
    expect(underscoreAttempt).toBeNull();
    expect(await prisma.ssoIdentity.count({ where: { userId: dotId } })).toBe(
      0,
    );

    const pctEmail = `wild.pct-${suffix}@example.com`;
    const pctId = await makeUser(pctEmail, roleId);
    expect(
      await resolveSsoUser({
        provider: "google",
        providerId: `p-wild-percent-${suffix}`,
        email: `wild%pct-${suffix}@example.com`,
        name: "Impostor",
        emailVerified: true,
      }),
    ).toBeNull();
    expect(await prisma.ssoIdentity.count({ where: { userId: pctId } })).toBe(
      0,
    );

    const literalEmail = `Wild_Legacy-${suffix}@Example.COM`;
    const literalId = await makeUser(literalEmail, roleId);
    const literalLinked = await resolveSsoUser({
      provider: "google",
      providerId: `p-literal-${suffix}`,
      email: literalEmail.toLowerCase(),
      name: "Legacy Owner",
      emailVerified: true,
    });
    expect(literalLinked?.id).toBe(literalId);
  });

  it("normalizes provisioned SSO emails to lowercase", async () => {
    await updateSsoSettings({ autoProvisionRoleId: roleId });
    const email = `sso-case-provision-${suffix}@example.com`;
    emails.push(email);

    const result = await resolveSsoUser({
      provider: "google",
      providerId: `p-case-provision-${suffix}`,
      email: `SSO-Case-Provision-${suffix}@Example.COM`,
      name: "Newcomer",
      emailVerified: true,
    });

    expect(result?.email).toBe(email);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it("links one identity when two first sign-ins race for the same account", async () => {
    const email = `sso-race-${suffix}@example.com`;
    const existingId = await makeUser(email, roleId);
    const providerId = `p-race-${suffix}`;

    const [first, second] = await Promise.all([
      resolveSsoUser({
        provider: "google",
        providerId,
        email,
        name: "Racer",
        emailVerified: true,
      }),
      resolveSsoUser({
        provider: "google",
        providerId,
        email,
        name: "Racer",
        emailVerified: true,
      }),
    ]);

    expect(first?.id).toBe(existingId);
    expect(second?.id).toBe(existingId);
    expect(
      await prisma.ssoIdentity.count({ where: { userId: existingId } }),
    ).toBe(1);
  });

  it("provisions one account when two first sign-ins race for a new email", async () => {
    await updateSsoSettings({ autoProvisionRoleId: roleId });
    const email = `sso-race-new-${suffix}@example.com`;
    emails.push(email);
    const providerId = `p-race-new-${suffix}`;

    const [first, second] = await Promise.all([
      resolveSsoUser({
        provider: "google",
        providerId,
        email,
        name: "New Racer",
        emailVerified: true,
      }),
      resolveSsoUser({
        provider: "google",
        providerId,
        email,
        name: "New Racer",
        emailVerified: true,
      }),
    ]);

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(first?.id).toBe(second?.id);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
    expect(
      await prisma.ssoIdentity.count({
        where: { provider: "google", providerId },
      }),
    ).toBe(1);
  });

  it("shares one provisioned account across concurrent providers for the same email", async () => {
    await updateSsoSettings({ autoProvisionRoleId: roleId });
    const email = `sso-race-providers-${suffix}@example.com`;
    emails.push(email);
    const googleId = `p-race-providers-google-${suffix}`;
    const oidcId = `p-race-providers-oidc-${suffix}`;

    const [googleUser, oidcUser] = await Promise.all([
      resolveSsoUser({
        provider: "google",
        providerId: googleId,
        email,
        name: "Multi Provider",
        emailVerified: true,
      }),
      resolveSsoUser({
        provider: "oidc",
        providerId: oidcId,
        email,
        name: "Multi Provider",
        emailVerified: true,
      }),
    ]);

    expect(googleUser).not.toBeNull();
    expect(oidcUser).not.toBeNull();
    expect(googleUser?.id).toBe(oidcUser?.id);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
    expect(
      await prisma.ssoIdentity.count({
        where: { userId: googleUser!.id },
      }),
    ).toBe(2);
  });

  it("refuses linking an identity already owned by another user", async () => {
    const firstId = await makeUser(
      `sso-conflict-a-${suffix}@example.com`,
      roleId,
    );
    const secondId = await makeUser(
      `sso-conflict-b-${suffix}@example.com`,
      roleId,
    );
    const providerId = `p-conflict-${suffix}`;

    expect(await linkIdentity(firstId, "google", providerId)).toBe(true);
    expect(await linkIdentity(secondId, "google", providerId)).toBe(false);
    expect(
      await prisma.ssoIdentity.count({
        where: { provider: "google", providerId },
      }),
    ).toBe(1);
    expect(
      await prisma.ssoIdentity.count({ where: { userId: secondId } }),
    ).toBe(0);
    expect(await linkIdentity(firstId, "google", providerId)).toBe(true);
  });
});
