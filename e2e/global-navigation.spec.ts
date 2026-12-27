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

    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(
      page.getByRole("menuitem", { name: /^Record payment/ }),
    ).toBeVisible();
    for (const label of [
      "New student",
      "New trial",
      "New class",
      "Log incident",
      "New household",
    ]) {
      await expect(
        page.getByRole("menuitem", { name: new RegExp(`^${label}`) }),
      ).toHaveCount(0);
    }
    await page.keyboard.press("Escape");

    await page.keyboard.press("Control+K");
    const paletteDialog = page.getByRole("dialog");
    await expect(paletteDialog).toBeVisible();
    await paletteDialog.getByPlaceholder("Search pages...").fill("New student");
    await expect(paletteDialog.getByText("No results.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Viewer lacks students:create, so S does nothing; P opens open invoices.
    await page.evaluate(() =>
      (document.activeElement as HTMLElement | null)?.blur(),
    );
    await page.keyboard.press("s");
    await page.waitForTimeout(400);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.keyboard.press("p");
    await page.waitForURL(/\/memberships\/invoices\?status=OPEN$/);
  });
});
