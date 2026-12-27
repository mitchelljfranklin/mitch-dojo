import { expect, test } from "@playwright/test";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

test.describe("analytics", () => {
  test("renders the overview with stat cards, charts, and retention", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/analytics");
    await expect(
      page.getByRole("heading", { name: "Analytics" }),
    ).toBeVisible();

    // Overview stat cards
    await expect(page.getByText("Active students").first()).toBeVisible();
    await expect(
      page.getByText("Trials needing follow-up").first(),
    ).toBeVisible();
    await expect(page.getByText("Collected").first()).toBeVisible();
    await expect(page.getByText("Attendance rate").first()).toBeVisible();

    // Charts and breakdowns (default range is the last 90 days)
    await expect(page.getByText("Attendance — Last 90 days")).toBeVisible();
    await expect(page.getByText("Revenue — Last 90 days")).toBeVisible();
    await expect(page.getByText("Retention — at-risk members")).toBeVisible();
    await expect(page.getByText("Members per location")).toBeVisible();

    // The seeded E2E Dojo appears in the per-location table
    await expect(page.getByRole("cell", { name: "E2E Dojo" })).toBeVisible();
  });

  test("range presets update the URL, scope line and delta notes", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/analytics");
    const presets = page.getByRole("group", { name: "Date range preset" });
    await expect(
      presets.getByRole("link", { name: "90 days", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await presets.getByRole("link", { name: "30 days", exact: true }).click();
    await page.waitForURL(/range=30d/);
    await expect(
      presets.getByRole("link", { name: "30 days", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByText(/Scope: All locations · Last 30 days/).first(),
    ).toBeVisible();
    await expect(
      page.getByText(/vs previous Last 30 days/).first(),
    ).toBeVisible();
    await expect(
      page.getByText(/Attendance — Last 30 days/).first(),
    ).toBeVisible();

    await presets.getByRole("link", { name: "12 months", exact: true }).click();
    await page.waitForURL(/range=12m/);
    await expect(
      page.getByText(/Scope: All locations · Last 12 months/).first(),
    ).toBeVisible();
  });
});
