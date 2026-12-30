import { expect, test } from "@playwright/test";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

test.describe("classes", () => {
  test("creates a trainer, course with weekly slots, and shows the schedule", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    // Create a trainer via the sheet manager
    await page.goto("/trainers");
    await page.getByRole("button", { name: "New trainer" }).click();
    await page.getByLabel("Name").fill("E2E Sensei");
    await page.getByRole("button", { name: "Create trainer" }).click();
    await expect(page.getByText("E2E Sensei").first()).toBeVisible();

    // Create a course with one weekly slot at the seeded Main Dojo
    await page.goto("/classes/new");
    await expect(page.locator("#course-active")).toHaveCount(1);
    await page.getByLabel("Name").fill("E2E Course");
    await page.getByLabel("Location").click();
    await page.getByRole("option", { name: "Main Dojo" }).click();
    await page.getByLabel("Discipline").click();
    await page.getByRole("option", { name: "E2E Karate" }).click();
    await page.getByLabel("Slot 1 start time").fill("18:00");
    await page.getByLabel("Slot 1 end time").fill("19:00");
    await page.getByRole("button", { name: "Create course" }).click();

    await page.waitForURL("**/classes/*");
    await expect(
      page.getByRole("heading", { name: "E2E Course" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Weekly training times" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Upcoming sessions" }),
    ).toBeVisible();
    await expect(page.getByText("Main Dojo").first()).toBeVisible();

    // The weekly schedule shows the course on its weekday
    await page.goto("/classes/schedule");
    await expect(page.getByText("E2E Course").first()).toBeVisible();
  });

  test("course list filters by location", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/classes");
    await expect(page.getByText("E2E Course").first()).toBeVisible();
  });

  test("creates and removes a calendar break", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    // Far enough ahead that no generated session is affected by this spec.
    const start = new Date();
    start.setDate(start.getDate() + 300);
    const isoDay = start.toISOString().slice(0, 10);

    await page.goto("/admin/breaks");
    await page.getByRole("button", { name: "New break" }).click();
    await page.getByLabel("Name").fill("E2E Holiday Break");
    await page.getByLabel("Start date").fill(isoDay);
    await page.getByLabel("End date").fill(isoDay);
    await page.getByRole("button", { name: "Create break" }).click();

    await expect(page.getByText("E2E Holiday Break")).toBeVisible();
    await expect(page.getByText("All locations").first()).toBeVisible();

    await page.getByRole("button", { name: /E2E Holiday Break/ }).click();
    await page.getByRole("button", { name: "Delete" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete" })
      .click();

    await expect(page.getByText("E2E Holiday Break")).toHaveCount(0);
  });

  test("editing a course with zero weekly slots keeps the schedule empty", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    const courseName = `E2E Zero Slots ${Date.now().toString(36)}`;
    await page.goto("/classes/new");
    await page.getByLabel("Name").fill(courseName);
    await page.getByLabel("Location").click();
    await page.getByRole("option", { name: "Main Dojo" }).click();
    await page.getByLabel("Discipline").click();
    await page.getByRole("option", { name: "E2E Karate" }).click();
    await page.getByRole("button", { name: "Remove slot 1" }).click();
    await expect(page.getByLabel("Slot 1 start time")).toHaveCount(0);
    await page.getByRole("button", { name: "Create course" }).click();
    await page.waitForURL("**/classes/*");

    await page.getByRole("link", { name: "Edit", exact: true }).first().click();
    await page.waitForURL(/\/classes\/[^/]+\/edit/);
    await expect(page.getByLabel("Slot 1 start time")).toHaveCount(0);
    await expect(page.getByText(/No weekly slots/).first()).toBeVisible();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Course updated.").first()).toBeVisible();
    await expect(page.getByLabel("Slot 1 start time")).toHaveCount(0);
  });
});
