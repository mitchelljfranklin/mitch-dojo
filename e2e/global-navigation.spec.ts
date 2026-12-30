import { expect, test, type Page } from "@playwright/test";

import {
  E2E_ADMIN_EMAIL,
  E2E_ADMIN_PASSWORD,
  E2E_VIEWER_EMAIL,
  E2E_VIEWER_PASSWORD,
} from "./global-setup";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
  await page.waitForLoadState("networkidle");
}

test.describe("global create menu, command palette and shortcuts", () => {
  test("admin Create menu opens destinations and shortcuts are ignored while typing", async ({
    page,
  }) => {
    await signIn(page, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD);

    await page.getByRole("button", { name: "Create", exact: true }).click();
    for (const label of [
      "New student",
      "New trial",
      "New class",
      "Record payment",
      "Log incident",
      "New household",
    ]) {
      await expect(
        page.getByRole("menuitem", { name: new RegExp(`^${label}`) }),
      ).toBeVisible();
    }
    await page.getByRole("menuitem", { name: /^New student/ }).click();
    await page.waitForURL("**/students/new");

    // Typing in a form field must never trigger the single-key shortcuts or
    // open the command palette.
    const firstName = page.getByLabel("First name");
    await firstName.click();
    await firstName.pressSequentially("sam c p i");
    await expect(firstName).toHaveValue("sam c p i");
    await expect(page).toHaveURL(/\/students\/new$/);

    // The command palette filters and opens a destination with the keyboard.
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("Control+K");
    const paletteDialog = page.getByRole("dialog");
    await expect(paletteDialog).toBeVisible();
    const paletteInput = paletteDialog.getByPlaceholder("Search pages...");
    await expect(paletteInput).toBeFocused();
    await paletteInput.fill("Billing history");
    await expect(
      paletteDialog.getByRole("option", { name: /^Invoices/ }),
    ).toBeVisible();
    await page.keyboard.press("Enter");
    await page.waitForURL("**/memberships/invoices");

    // Typing a shortcut letter inside the palette input filters instead of
    // navigating away.
    await page.keyboard.press("Control+K");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.type("s");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page).toHaveURL(/\/memberships\/invoices/);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Single-key create shortcuts navigate outside editable surfaces.
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("s");
    await page.waitForURL("**/students/new");

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("c");
    await page.waitForURL("**/classes/new");

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("p");
    await page.waitForURL(/\/memberships\/invoices\?status=OPEN$/);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("i");
    await page.waitForURL(/\/incidents\?new=1$/);
  });

  test("viewer sees only permitted create actions and palette destinations", async ({
    page,
  }) => {
    await signIn(page, E2E_VIEWER_EMAIL, E2E_VIEWER_PASSWORD);

    // Viewer has no create/edit permissions, so the Create menu is hidden.
    await expect(
      page.getByRole("button", { name: "Create", exact: true }),
    ).toHaveCount(0);

    await page.keyboard.press("Control+K");
    const paletteDialog = page.getByRole("dialog");
    await expect(paletteDialog).toBeVisible();
    await paletteDialog.getByPlaceholder("Search pages...").fill("New student");
    await expect(paletteDialog.getByText("No results.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Viewer lacks create/edit permissions, so single-key shortcuts do nothing.
    await page.evaluate(() =>
      (document.activeElement as HTMLElement | null)?.blur(),
    );
    await page.keyboard.press("s");
    await page.waitForTimeout(400);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.keyboard.press("p");
    await page.waitForTimeout(400);
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("sidebar shortcut is ignored in editable and modal contexts", async ({
    page,
  }) => {
    await signIn(page, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD);
    const expandedSidebar = page.locator(
      '[data-slot="sidebar"][data-state="expanded"]',
    );

    await page.goto("/students/new");
    await page.getByLabel("First name").fill("Ada");
    await expect(page.getByLabel("First name")).toBeFocused();
    await page.keyboard.press("Control+b");
    await expect(expandedSidebar).toHaveCount(1);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Control+b");
    await expect(expandedSidebar).toHaveCount(1);
    await page.keyboard.press("Escape");

    await page.keyboard.press("Control+b");
    await expect(
      page.locator('[data-slot="sidebar"][data-state="collapsed"]'),
    ).toHaveCount(1);
  });

  test("sidebar collapse state persists across reload", async ({ page }) => {
    await signIn(page, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD);
    await expect(
      page.locator('[data-slot="sidebar"][data-state="expanded"]'),
    ).toHaveCount(1);

    await page.getByRole("button", { name: "Toggle sidebar" }).click();
    await expect(
      page.locator('[data-slot="sidebar"][data-state="collapsed"]'),
    ).toHaveCount(1);

    await page.reload();
    await expect(
      page.locator('[data-slot="sidebar"][data-state="collapsed"]'),
    ).toHaveCount(1);
  });

  test("staff pages expose a single main landmark", async ({ page }) => {
    await signIn(page, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD);
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("main#main-content")).toHaveCount(1);

    await page.goto("/students");
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("main#main-content")).toHaveCount(1);
  });

  test("desktop sidebar mirrors to the inline start in RTL", async ({
    page,
  }) => {
    await signIn(page, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD);
    await page
      .context()
      .addCookies([
        { name: "NEXT_LOCALE", value: "ar", url: "http://localhost:3000" },
      ]);
    await page.goto("/dashboard");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    const container = page.locator('[data-slot="sidebar-container"]');
    const box = await container.boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(box!.x).toBeGreaterThan(viewport!.width / 2);
  });

  test("mobile sidebar closes after navigating", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD);

    await page.getByRole("button", { name: "Toggle sidebar" }).click();
    const mobileSidebar = page.locator(
      '[data-sidebar="sidebar"][data-mobile="true"]',
    );
    await expect(mobileSidebar).toBeVisible();

    await mobileSidebar
      .getByRole("link", { name: "Students", exact: true })
      .click();
    await page.waitForURL("**/students");
    await expect(mobileSidebar).toBeHidden();

    await page.goBack();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(mobileSidebar).toBeHidden();
  });
});
