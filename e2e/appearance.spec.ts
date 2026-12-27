import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";
import {
  getAppearanceSettings,
  updateAppearanceSettings,
} from "@/lib/settings";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("appearance and general settings", () => {
  test("saves custom primary and secondary colours across reloads", async ({
    page,
  }) => {
    const original = await getAppearanceSettings();
    try {
      await signIn(page);
      await page.goto("/admin/appearance");
      await page.locator('input[name="primaryHex"]').fill("#123456");
      await page.locator('input[name="secondaryHex"]').fill("#654321");
      await page.getByRole("button", { name: "Save appearance" }).click();
      await expect(page.getByText("Appearance settings saved.")).toBeVisible();
      await page.reload();
      await expect(page.locator('input[name="primaryHex"]')).toHaveValue(
        "#123456",
      );
      await expect(page.locator('input[name="secondaryHex"]')).toHaveValue(
        "#654321",
      );
    } finally {
      await updateAppearanceSettings(original);
      await prisma.$disconnect();
    }
  });

  test("general booking copy previews live, resets, and saves to appearance", async ({
    page,
  }) => {
    const original = await getAppearanceSettings();
    try {
      await signIn(page);
      await page.goto("/admin/general");
      const headline = page.locator("#general-booking-headline");
      await expect(headline).toHaveValue(original.bookingHeadline);
      await headline.fill("E2E booking headline");
      await expect(
        page.getByRole("heading", { name: "E2E booking headline" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Reset" }).click();
      await expect(headline).toHaveValue(original.bookingHeadline);

      await headline.fill("E2E booking headline");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(
        page.getByText("Organization settings saved."),
      ).toBeVisible();
      await page.goto("/book");
      await expect(
        page.getByRole("heading", { name: "E2E booking headline" }),
      ).toBeVisible();
    } finally {
      await updateAppearanceSettings(original);
      await prisma.$disconnect();
    }
  });
});
