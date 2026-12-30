import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  countConfiguredSsoProviders,
  isSsoOnlyActive,
  shouldShowLocalAuth,
} from "@/lib/break-glass";
import {
  clearBreakGlassGrant,
  consumeBreakGlassHash,
  getBreakGlassGrant,
  getBreakGlassHash,
  getBreakGlassStatus,
  getSsoSecret,
  getSsoSettings,
  setBreakGlassGrant,
  setBreakGlassHash,
  updateSsoSettings,
} from "@/lib/settings";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

const SSO_KEYS = [
  "sso.entraIdClientSecret",
  "sso.googleClientSecret",
  "sso.oidcClientSecret",
  "sso.breakGlassHash",
  "sso.breakGlassGrantUntil",
];

beforeAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.appSetting.deleteMany({ where: { key: { in: SSO_KEYS } } });
  await prisma.appSetting.deleteMany({
    where: { key: { startsWith: "sso.", not: { in: SSO_KEYS } } },
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.appSetting.deleteMany({ where: { key: { in: SSO_KEYS } } });
  await prisma.appSetting.deleteMany({
    where: { key: { startsWith: "sso.", not: { in: SSO_KEYS } } },
  });
});

describe.skipIf(!hasTestDatabase)("sso settings", () => {
  it("defaults to everything disabled with no stored rows", async () => {
    const view = await getSsoSettings();
    expect(view.entraIdEnabled).toBe(false);
    expect(view.googleEnabled).toBe(false);
    expect(view.oidcEnabled).toBe(false);
    expect(view.disableLocalAuth).toBe(false);
    expect(view.autoProvisionRoleId).toBe("");
    expect(view.entraIdSecretConfigured).toBe(false);
  });

  it("round-trips non-secret fields and never returns secrets in the view", async () => {
    await updateSsoSettings({
      entraIdEnabled: true,
      entraIdClientId: `client-${suffix}`,
      entraIdClientSecret: `secret-${suffix}`,
      allowedDomain: "Example.com",
    });

    const view = await getSsoSettings();
    expect(view.entraIdEnabled).toBe(true);
    expect(view.entraIdClientId).toBe(`client-${suffix}`);
    expect(view.allowedDomain).toBe("example.com");
    expect(view.entraIdSecretConfigured).toBe(true);

    const raw = JSON.stringify(view);
    expect(raw).not.toContain(`secret-${suffix}`);
  });

  it("decrypts the stored secret on demand", async () => {
    await expect(getSsoSecret("entraId")).resolves.toBe(`secret-${suffix}`);
  });

  it("keeps an existing secret when the update sends a blank one", async () => {
    await updateSsoSettings({ entraIdClientSecret: "" });
    await expect(getSsoSecret("entraId")).resolves.toBe(`secret-${suffix}`);
  });

  it("returns null for an undecryptable secret instead of throwing", async () => {
    await updateSsoSettings({ disableLocalAuth: true });
    await prisma.appSetting.update({
      where: { key: "sso.entraIdClientSecret" },
      data: { value: "not-valid-ciphertext" },
    });
    await expect(getSsoSecret("entraId")).resolves.toBeNull();

    const view = await getSsoSettings();
    expect(view.disableLocalAuth).toBe(true);
    expect(view.entraIdSecretConfigured).toBe(false);
    const providerCount = countConfiguredSsoProviders(view);
    expect(providerCount).toBe(0);
    expect(isSsoOnlyActive(view.disableLocalAuth, providerCount)).toBe(false);
    expect(
      shouldShowLocalAuth({
        disableLocalAuth: view.disableLocalAuth,
        ssoProviderCount: providerCount,
        breakGlassValid: false,
      }),
    ).toBe(true);
  });
});

describe.skipIf(!hasTestDatabase)("break-glass storage", () => {
  it("round-trips until consumed, then reads as absent", async () => {
    await clearBreakGlassGrant();
    await prisma.appSetting.deleteMany({
      where: { key: "sso.breakGlassHash" },
    });
    await expect(getBreakGlassStatus()).resolves.toEqual({
      active: false,
      createdAt: null,
      expiresAt: null,
    });

    await setBreakGlassHash("$2a$12$hashplaceholder");

    const before = await getBreakGlassHash();
    expect(before).toBe("$2a$12$hashplaceholder");

    await expect(setBreakGlassGrant("$2a$12$hashplaceholder")).resolves.toBe(
      true,
    );
    await expect(getBreakGlassGrant()).resolves.toBe("$2a$12$hashplaceholder");
    await expect(consumeBreakGlassHash("$2a$12$hashplaceholder")).resolves.toBe(
      true,
    );
    await expect(getBreakGlassHash()).resolves.toBeNull();
    await expect(getBreakGlassGrant()).resolves.toBeNull();
    await expect(getBreakGlassStatus()).resolves.toEqual({
      active: false,
      createdAt: null,
      expiresAt: null,
    });
  });

  it("does not time-limit newly generated recovery keys by age", async () => {
    const createdAt = await setBreakGlassHash("$2a$12$recovery-key");
    expect(Date.parse(createdAt)).not.toBeNaN();

    const row = await prisma.appSetting.findUnique({
      where: { key: "sso.breakGlassHash" },
    });
    const stored = row?.value as Record<string, unknown>;
    expect(stored.createdAt).toBe(createdAt);
    expect(stored.expiresAt).toBeUndefined();

    const oldCreatedAt = new Date(Date.now() - 400 * 86_400_000).toISOString();
    await prisma.appSetting.update({
      where: { key: "sso.breakGlassHash" },
      data: {
        value: {
          hash: "$2a$12$recovery-key",
          createdAt: oldCreatedAt,
          consumed: false,
        },
      },
    });
    await expect(getBreakGlassHash()).resolves.toBe("$2a$12$recovery-key");
    await expect(getBreakGlassStatus()).resolves.toEqual({
      active: true,
      createdAt: oldCreatedAt,
      expiresAt: null,
    });
  });

  it("honours the legacy expiry on records written by earlier versions", async () => {
    const expiredAt = new Date(Date.now() - 1000).toISOString();
    await prisma.appSetting.update({
      where: { key: "sso.breakGlassHash" },
      data: {
        value: {
          hash: "$2a$12$hashplaceholder2",
          expiresAt: expiredAt,
          consumed: false,
        },
      },
    });
    await expect(getBreakGlassHash()).resolves.toBeNull();
    await expect(getBreakGlassStatus()).resolves.toEqual({
      active: false,
      createdAt: null,
      expiresAt: null,
    });

    const futureExpiry = new Date(Date.now() + 60_000).toISOString();
    await prisma.appSetting.update({
      where: { key: "sso.breakGlassHash" },
      data: {
        value: {
          hash: "$2a$12$legacy-future",
          expiresAt: futureExpiry,
          consumed: false,
        },
      },
    });
    await expect(getBreakGlassHash()).resolves.toBe("$2a$12$legacy-future");
    await expect(getBreakGlassStatus()).resolves.toEqual({
      active: true,
      createdAt: null,
      expiresAt: futureExpiry,
    });
  });

  it("revokes the previous token and active grant when a new one is generated", async () => {
    await setBreakGlassHash("$2a$12$old");
    await expect(setBreakGlassGrant("$2a$12$old")).resolves.toBe(true);
    await expect(getBreakGlassGrant()).resolves.toBe("$2a$12$old");

    await setBreakGlassHash("$2a$12$new");

    await expect(getBreakGlassHash()).resolves.toBe("$2a$12$new");
    await expect(getBreakGlassGrant()).resolves.toBeNull();
  });

  it("binds grants and consumption to the verified key revision", async () => {
    await setBreakGlassHash("$2a$12$revision-a");
    await expect(setBreakGlassGrant("$2a$12$revision-b")).resolves.toBe(false);
    await expect(getBreakGlassGrant()).resolves.toBeNull();

    await expect(setBreakGlassGrant("$2a$12$revision-a")).resolves.toBe(true);
    await setBreakGlassHash("$2a$12$revision-b");

    // The old grant was revoked with the old key and cannot burn the new key.
    await expect(getBreakGlassGrant()).resolves.toBeNull();
    await expect(consumeBreakGlassHash("$2a$12$revision-a")).resolves.toBe(
      false,
    );
    await expect(getBreakGlassHash()).resolves.toBe("$2a$12$revision-b");

    await expect(setBreakGlassGrant("$2a$12$revision-b")).resolves.toBe(true);
    const expiredGrant = {
      until: new Date(Date.now() - 1000).toISOString(),
      keyHash: "$2a$12$revision-b",
    };
    await prisma.appSetting.update({
      where: { key: "sso.breakGlassGrantUntil" },
      data: { value: expiredGrant },
    });
    await expect(getBreakGlassGrant()).resolves.toBeNull();
    await expect(consumeBreakGlassHash("$2a$12$revision-b")).resolves.toBe(
      false,
    );
    await expect(getBreakGlassHash()).resolves.toBe("$2a$12$revision-b");
  });

  it("stores only the bcrypt hash — never the raw token", async () => {
    await setBreakGlassHash("$2a$12$hashed-token-representation");
    const row = await prisma.appSetting.findUnique({
      where: { key: "sso.breakGlassHash" },
    });
    const stored = JSON.stringify(row?.value ?? "");
    // The bcrypt hash is one-way; the plaintext token never touches the DB.
    expect(stored).toContain("$2a$12$hashed-token-representation");
    expect(await getBreakGlassHash()).toBe(
      "$2a$12$hashed-token-representation",
    );
  });
});
