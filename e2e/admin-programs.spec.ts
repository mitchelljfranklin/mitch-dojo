import { expect, test } from "@playwright/test";

import {
  getAppearanceSettings,
  getSsoSettings,
  updateAppearanceSettings,
  updateSsoSettings,
} from "@/lib/settings";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

async function loginAsAdmin(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("admin programs & platform screens", () => {
  test("membership settings show a live invoice preview and consequence callout", async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/memberships");
    await expect(
      page.getByText("Sample invoice preview").first(),
    ).toBeVisible();
    await expect(
      page.getByText("Billing", { exact: true }).first(),
    ).toBeVisible();
    const autoGenerateName = "Generate recurring invoices automatically";
    const autoGenerate = page.getByRole("checkbox", {
      name: autoGenerateName,
    });
    const wasChecked = await autoGenerate.isChecked();
    if (!wasChecked) {
      // Make the saved value true first so turning it off is a real change
      // against the persisted settings (a seeded test DB may start false).
      await autoGenerate.check();
      await page
        .getByRole("button", { name: "Save membership settings" })
        .click();
      await expect(
        page.getByText("Membership settings saved.").first(),
      ).toBeVisible();
      await page.reload();
      await page.waitForLoadState("networkidle");
    }
    const autoGenerateCurrent = page.getByRole("checkbox", {
      name: autoGenerateName,
    });
    await autoGenerateCurrent.uncheck();
    await expect(
      page
        .getByText("Recurring invoices will stop being generated automatically")
        .first(),
    ).toBeVisible();
    if (wasChecked) {
      await autoGenerateCurrent.check();
    } else {
      // Persist the original false value back before checking the preview.
      await page
        .getByRole("button", { name: "Save membership settings" })
        .click();
      await expect(
        page.getByText("Membership settings saved.").first(),
      ).toBeVisible();
    }

    await page.getByLabel("Tax / GST rate (%)").fill("10");
    await expect(page.getByText("$198.00").first()).toBeVisible();
  });

  test("storage screen shows provider cards, upload rules and status", async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/storage");
    await expect(page.getByRole("radio", { name: /Local disk/ })).toBeChecked();
    await expect(
      page.getByText("Local disk & upload rules").first(),
    ).toBeVisible();
    await expect(page.getByText("Storage status").first()).toBeVisible();
  });

  test("sign-in screen shows real copyable callback URLs and provisioning panel", async ({
    page,
  }) => {
    const originalSso = await getSsoSettings();
    try {
      await loginAsAdmin(page);
      await page.goto("/admin/sign-in");
      await expect(
        page.getByText("Provisioning & access").first(),
      ).toBeVisible();
      await expect(
        page.getByText("Anti-lock-out protection").first(),
      ).toBeVisible();
      await expect(
        page.getByRole("radio", { name: "Microsoft Entra ID" }),
      ).toBeVisible();
      await page.getByRole("radio", { name: "Microsoft Entra ID" }).click();
      const callbackInput = page
        .locator(
          'input[readonly][value*="/api/auth/callback/microsoft-entra-id"]',
        )
        .first();
      await expect(callbackInput).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Copy" }).first(),
      ).toBeVisible();

      const googleCard = page
        .locator("label")
        .filter({ has: page.getByRole("radio", { name: "Google Workspace" }) });
      await page.getByRole("radio", { name: "Google Workspace" }).click();
      await expect(page.locator('input[name="googleClientId"]')).toBeVisible();
      await expect(page.locator('input[name="entraIdClientId"]')).toBeHidden();
      await expect(
        page
          .locator('input[readonly][value*="/api/auth/callback/google"]')
          .first(),
      ).toBeVisible();
      if (
        (await page.locator("#googleEnabled").getAttribute("aria-checked")) !==
        "true"
      ) {
        await page.locator("#googleEnabled").click();
      }
      await expect(googleCard).toContainText("On");
      const googleClientId = `e2e-sso-${Date.now()}`;
      await page.locator("#googleClientId").fill(googleClientId);

      await page.getByRole("radio", { name: "Custom OIDC" }).click();
      await expect(page.locator('input[name="oidcIssuer"]')).toBeVisible();
      await expect(
        page
          .locator('input[readonly][value*="/api/auth/callback/oidc"]')
          .first(),
      ).toBeVisible();

      // Hidden provider panels still submit their saved values.
      await page.getByRole("radio", { name: "Microsoft Entra ID" }).click();
      const ssoForm = page
        .locator("form")
        .filter({ has: page.locator('input[name="googleClientId"]') });
      await ssoForm.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.getByText("SSO settings saved.").first()).toBeVisible();
      await page.reload();
      await page.getByRole("radio", { name: "Google Workspace" }).click();
      await expect(page.locator("#googleClientId")).toHaveValue(googleClientId);
      await expect(page.locator("#googleEnabled")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await expect(googleCard).toContainText("On");
    } finally {
      await updateSsoSettings({
        entraIdEnabled: originalSso.entraIdEnabled,
        entraIdClientId: originalSso.entraIdClientId,
        googleEnabled: originalSso.googleEnabled,
        googleClientId: originalSso.googleClientId,
        oidcEnabled: originalSso.oidcEnabled,
        oidcName: originalSso.oidcName,
        oidcIssuer: originalSso.oidcIssuer,
        oidcClientId: originalSso.oidcClientId,
        autoProvisionRoleId: originalSso.autoProvisionRoleId,
        allowedDomain: originalSso.allowedDomain,
        disableLocalAuth: originalSso.disableLocalAuth,
      });
    }
  });

  test("admin workspace stays full width regardless of the appearance setting", async ({
    page,
  }) => {
    const original = await getAppearanceSettings();
    try {
      await updateAppearanceSettings({ ...original, pageWidth: "constrained" });
      await loginAsAdmin(page);
      await page.goto("/admin");
      await expect(page.locator("#main-content")).not.toHaveClass(/max-w-/);
      await page.goto("/admin/general");
      await expect(page.locator("#main-content")).not.toHaveClass(/max-w-/);
      await page.goto("/admin/learning");
      await expect(page.locator("#main-content")).not.toHaveClass(/max-w-/);
      await page.goto("/profile");
      await expect(page.locator("#main-content")).toHaveClass(/max-w-6xl/);
    } finally {
      await updateAppearanceSettings(original);
    }
  });

  test("scheduling screen shows status, real jobs and the GET cron endpoint", async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/scheduling");
    await expect(page.getByText("Scheduler status").first()).toBeVisible();
    await expect(page.getByText("External cron trigger").first()).toBeVisible();
    await expect(
      page.locator('input[readonly][value*="/api/cron/run"]').first(),
    ).toBeVisible();
    await expect(
      page
        .getByText(
          "Orphan-file sweep — deletes unreferenced storage files older than one hour",
        )
        .first(),
    ).toBeVisible();
  });

  test("health screen shows all checks, deployment details and diagnostics", async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/health");
    await expect(page.getByText("Deployment details").first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Copy diagnostics" }),
    ).toBeVisible();
    for (const check of [
      "Application",
      "Database",
      "Storage",
      "Email delivery",
      "Scheduler",
      "Auth & secrets",
    ]) {
      await expect(
        page.getByText(check, { exact: true }).first(),
      ).toBeVisible();
    }
  });

  test("audit log has a details column and keeps filters", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/audit");
    await expect(page.getByLabel("Action")).toBeVisible();
    await expect(page.getByLabel("From")).toBeVisible();
    await expect(
      page.getByRole("columnheader", { name: "Details" }),
    ).toBeVisible();
  });
});
