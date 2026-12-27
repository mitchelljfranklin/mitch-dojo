import { expect, test } from "@playwright/test";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

test.describe("authentication", () => {
  test("signs in, reaches the dashboard, and signs out", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();

    await page.waitForURL("**/dashboard");
    await expect(
      page.getByRole("heading", { name: "Welcome, E2E Admin" }),
    ).toBeVisible();

    // Admin nav button in the header + sidebar Settings entry
    await expect(
      page.getByRole("link", { name: "Admin" }).first(),
    ).toBeVisible();

    // The Admin index is a real landing page with a searchable directory,
    // setup checklist, health summary and recent activity.
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Admin", exact: true }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Settings directory")).toBeVisible();
    await expect(page.getByText("Setup checklist")).toBeVisible();
    await expect(page.getByText("Health summary")).toBeVisible();
    await expect(page.getByText("Recent admin activity")).toBeVisible();
    await page.getByRole("searchbox", { name: "Find a setting" }).fill("SMTP");
    await expect(
      page.getByRole("link", { name: /SMTP/ }).first(),
    ).toBeVisible();
    await page.getByRole("searchbox", { name: "Find a setting" }).fill("");

    // Navigate to the admin area; the settings page runs many queries
    // (including the audit log) so allow a slower first render.
    await page.goto("/admin/general");
    await expect(page.getByRole("heading", { name: "General" })).toBeVisible({
      timeout: 10_000,
    });

    // The General page carries the Organization and Appearance cards
    // (regression guard: these were once silently dropped). Scope to the page
    // content so the sidebar Appearance link is not matched too.
    const mainContent = page.locator("#main-content");
    await expect(
      mainContent.getByText("Organization", { exact: true }),
    ).toBeVisible();
    await expect(
      mainContent.getByText("Appearance", { exact: true }),
    ).toBeVisible();

    // Admin sidebar shows the section groups (regression guard: the Users
    // and Roles section links were once lost in an edit).
    await expect(page.getByRole("link", { name: "Users" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Roles" })).toBeVisible();

    // Sign out via the user menu
    await page
      .getByRole("button", { name: /E2E Admin/i })
      .first()
      .click();
    await page.getByRole("menuitem", { name: /sign out|log out/i }).click();
    await page.waitForURL("**/login**");
  });

  test("rejects wrong credentials", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Invalid email or password.")).toBeVisible();
  });
});
