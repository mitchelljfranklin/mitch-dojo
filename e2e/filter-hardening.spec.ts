import { expect, test, type Page } from "@playwright/test";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

// List filters are plain URLs: they get bookmarked, shared, and hand-edited.
// A value the database cannot represent must fall back, never take the page
// down with "Something went wrong".

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

async function expectPageRendered(page: Page) {
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.locator("h1").first()).toBeVisible();
}

test.describe("filter hardening", () => {
  test("attendance falls back to the default range for non-dates", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/attendance?from=not-a-date&to=2026-13-45");

    await expectPageRendered(page);
    // The inputs show the effective range, not the garbage that arrived.
    await expect(page.locator("#attendance-from")).toHaveValue(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    await expect(page.locator("#attendance-to")).toHaveValue(
      /^\d{4}-\d{2}-\d{2}$/,
    );
  });

  test("audit log survives a non-numeric page and an oversized page size", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/admin/audit?auditPage=abc&auditPageSize=999999");

    await expectPageRendered(page);
  });

  test("email log survives a negative page and an oversized page size", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/admin/email-log?emailLogPage=-1&emailLogPageSize=999999");

    await expectPageRendered(page);
  });

  test("a stale status placeholder no longer empties the student list", async ({
    page,
  }) => {
    await signIn(page);
    // URLs like this were produced by the old filter bug; they are still in
    // people's history, so they must degrade to "no status filter".
    await page.goto("/students?status=__all__&locationId=__all__");

    await expectPageRendered(page);
    await expect(page.getByText("E2E Attend Kid").first()).toBeVisible();
  });
});
