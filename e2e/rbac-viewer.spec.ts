import { expect, test } from "@playwright/test";

import { E2E_VIEWER_EMAIL, E2E_VIEWER_PASSWORD } from "./global-setup";

// RBAC: gated controls are hidden (not greyed out) for low-privilege roles.
test.describe("rbac viewer", () => {
  test("viewer has no manage controls", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_VIEWER_EMAIL);
    await page.getByLabel("Password").fill(E2E_VIEWER_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();

    await page.waitForURL("**/dashboard");
    // Viewer has no admin-area permission, so the header Admin gear/link is hidden.
    await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Students", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Schedule", exact: true }),
    ).toBeVisible();

    // Direct navigation to the admin area bounces back to the dashboard.
    await page.goto("/admin");
    await page.waitForURL("**/dashboard");

    // The legacy settings shim bounces too (no admin permissions).
    await page.goto("/settings");
    await page.waitForURL("**/dashboard");
  });
});
