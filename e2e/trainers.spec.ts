import { expect, test } from "@playwright/test";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

const suffix = Date.now().toString(36);
const trainerName = `Roster Sensei ${suffix}`;

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("trainers roster", () => {
  test("shows readiness banner, filters, enriched cards and direct verifications action", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/trainers");

    await expect(page.getByRole("heading", { name: "Trainers" })).toBeVisible();
    await expect(
      page.getByText(
        /trainer(s)? (need|needs) verification attention|All trainer verifications are up to date/,
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Verification types" }),
    ).toHaveAttribute("href", "/admin/verifications");

    // Status and verification-state filters are URL-backed and validated.
    await page.locator("#trainer-status-filter").selectOption("inactive");
    await expect(page).toHaveURL(/status=inactive/);
    await page
      .locator("#trainer-verification-filter")
      .selectOption("attention");
    await expect(page).toHaveURL(/verification=attention/);
    await page.goto("/trainers?status=bogus&verification=bogus");
    await expect(page.getByRole("heading", { name: "Trainers" })).toBeVisible();
    await expect(page.getByText("Something went wrong")).toHaveCount(0);

    // Create a trainer with phone and bio; card shows contact + account state.
    await page.goto("/trainers");
    await page.getByRole("button", { name: "New trainer" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill(trainerName);
    await dialog.getByLabel("Phone").fill("0412 555 999");
    await dialog.getByLabel("Bio").fill("Roster bio for e2e coverage.");
    await dialog.getByRole("button", { name: "Create trainer" }).click();
    await expect(page.getByText(trainerName).first()).toBeVisible();

    await page.locator("#trainer-search").fill(trainerName);
    await expect(page).toHaveURL(/q=Roster/);
    const card = page
      .locator('[data-slot="section-card"]')
      .filter({ hasText: trainerName })
      .first();
    await expect(card.getByText("0412 555 999")).toBeVisible();
    await expect(card.getByText("Roster bio for e2e coverage.")).toBeVisible();
    await expect(card.getByText("No linked account")).toBeVisible();

    // Direct Verifications action opens the editor sheet on the trainer.
    await card
      .getByRole("button", { name: `Verifications ${trainerName}` })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("Verifications").first()).toBeVisible();
    await page.keyboard.press("Escape");
  });
});
