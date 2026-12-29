import { expect, test } from "@playwright/test";

import { hashBreakGlassToken } from "@/lib/break-glass";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";
import { prisma } from "@/lib/prisma";

const SSO_KEYS = [
  "sso.entraIdEnabled",
  "sso.entraIdClientId",
  "sso.entraIdClientSecret",
  "sso.googleEnabled",
  "sso.googleClientId",
  "sso.googleClientSecret",
  "sso.oidcEnabled",
  "sso.oidcName",
  "sso.oidcIssuer",
  "sso.oidcClientId",
  "sso.oidcClientSecret",
  "sso.autoProvisionRoleId",
  "sso.allowedDomain",
  "sso.disableLocalAuth",
  "sso.breakGlassHash",
  "sso.breakGlassGrantUntil",
];

async function seedSsoSetting(key: string, value: string | boolean) {
  await prisma.appSetting.upsert({
    where: { key },
    update: { value, category: "sso" },
    create: { key, category: "sso", value },
  });
}

// Seeds a fully configured Google provider (enable + client id + encrypted
// secret) the way the SSO form would, then whatever else the test asks for.
async function seedGoogleSso() {
  const { encryptSecret } = await import("@/lib/crypto");
  await seedSsoSetting("sso.googleEnabled", true);
  await seedSsoSetting("sso.googleClientId", "e2e-google-client-id");
  await seedSsoSetting(
    "sso.googleClientSecret",
    encryptSecret("e2e-google-client-secret"),
  );
}

test.describe("sso login page", () => {
  test.afterAll(async () => {
    await prisma.appSetting.deleteMany({ where: { key: { in: SSO_KEYS } } });
    await prisma.$disconnect();
  });

  test("shows SSO buttons alongside the local form by default", async ({
    page,
  }) => {
    await seedGoogleSso();

    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Staff sign in", level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("My Dojo", { exact: true })).toBeVisible();
    const ssoButton = page.getByRole("button", { name: "Sign in with Google" });
    await expect(ssoButton).toBeVisible();
    // Local form still present while local auth is not disabled
    await expect(page.getByLabel("Password")).toBeVisible();
  });

  test("hides the local form in SSO-only mode", async ({ page }) => {
    await seedGoogleSso();
    await seedSsoSetting("sso.disableLocalAuth", true);

    await page.goto("/login");
    await expect(
      page.getByRole("button", { name: "Sign in with Google" }),
    ).toBeVisible();
    await expect(page.getByLabel("Password")).toHaveCount(0);
    await expect(
      page.getByText("single sign-on only", { exact: false }),
    ).toBeVisible();
  });

  test("ignores disableLocalAuth while no provider is fully configured", async ({
    page,
  }) => {
    await seedSsoSetting("sso.disableLocalAuth", true);
    await prisma.appSetting.deleteMany({
      where: { key: "sso.googleClientSecret" },
    });

    await page.goto("/login");
    // No SSO button rendered (half-configured provider) and the anti-lock-out
    // rule keeps the local form visible.
    await expect(
      page.getByRole("button", { name: /Sign in with/ }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Password")).toBeVisible();
  });

  test("a break-glass recovery URL survives opens and failures, then burns on successful sign-in", async ({
    page,
  }) => {
    await seedGoogleSso();
    await seedSsoSetting("sso.disableLocalAuth", true);

    const { generateBreakGlassToken } = await import("@/lib/break-glass");
    const { getBreakGlassGrant, getBreakGlassHash, setBreakGlassHash } =
      await import("@/lib/settings");
    const token = generateBreakGlassToken();
    const storedHash = await hashBreakGlassToken(token);
    // Store through the real accessor so the record shape matches what the
    // login page reads.
    await setBreakGlassHash(storedHash);

    await page.goto(`/login?breakGlass=${token}`);
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByText("Break-glass URL active.")).toBeVisible();
    await expect(
      page.getByText(
        "Local sign-in is shown for this one-time visit; the URL is consumed after a successful local sign-in.",
      ),
    ).toBeVisible();
    // Opening the URL mints the short-lived grant but does not consume it.
    await expect(getBreakGlassHash()).resolves.toBe(storedHash);

    await page.goto(`/login?breakGlass=${token}`);
    await expect(page.getByLabel("Password")).toBeVisible();

    // A failed sign-in leaves the recovery URL active for another try.
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill("definitely-wrong-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByText("Invalid email or password.")).toBeVisible();
    await expect(getBreakGlassHash()).resolves.toBe(storedHash);

    // The break-glass grant unlocks the credentials callback — SSO-only mode
    // would otherwise reject this local sign-in — and a successful sign-in
    // consumes the recovery URL.
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/dashboard");
    await expect(getBreakGlassHash()).resolves.toBeNull();
    await expect(getBreakGlassGrant()).resolves.toBeNull();

    // Signed out again: SSO-only blocks the local form, and the burned URL no
    // longer restores it.
    await page.context().clearCookies();
    await page.goto("/login");
    await expect(page.getByLabel("Password")).toHaveCount(0);
    await page.goto(`/login?breakGlass=${token}`);
    await expect(page.getByLabel("Password")).toHaveCount(0);
  });

  test("normal local sign-in does not consume a stored recovery URL", async ({
    page,
  }) => {
    await seedSsoSetting("sso.disableLocalAuth", false);
    const { generateBreakGlassToken } = await import("@/lib/break-glass");
    const { getBreakGlassHash, setBreakGlassHash } =
      await import("@/lib/settings");
    const token = generateBreakGlassToken();
    const storedHash = await hashBreakGlassToken(token);
    await setBreakGlassHash(storedHash);

    await page.goto(`/login?breakGlass=${token}`);
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByText("Break-glass URL active.")).toHaveCount(0);

    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/dashboard");

    await expect(getBreakGlassHash()).resolves.toBe(storedHash);
  });
});
