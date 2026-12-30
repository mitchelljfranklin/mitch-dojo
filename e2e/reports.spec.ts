import { expect, test, type Page } from "@playwright/test";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("reports", () => {
  test("tabs, window/location filters, print-hidden chrome and outstanding card", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();

    const tabs = page.getByRole("navigation", { name: "Report sections" });
    const attendanceTab = tabs.getByRole("link", { name: /^Attendance/ });
    const revenueTab = tabs.getByRole("link", { name: /^Revenue/ });
    const celebrationsTab = tabs.getByRole("link", { name: /^Celebrations/ });
    await expect(attendanceTab).toHaveAttribute("aria-current", "page");
    for (const tab of [attendanceTab, revenueTab, celebrationsTab]) {
      await expect(tab).toBeVisible();
      await expect(tab).toContainText(/\d+/);
    }
    await expect(
      page.getByRole("heading", { name: "Attendance rate" }),
    ).toBeVisible();

    // Attendance window filter is URL-backed and reports the selected range.
    const attendanceWindow = page.getByRole("combobox", {
      name: "Report date window",
    });
    await expect(attendanceWindow).toContainText("Last 30 days");
    await attendanceWindow.click();
    await page.getByRole("option", { name: "Last 90 days" }).click();
    await page.waitForURL(/days=90/);
    await expect(page.getByText(/Last 90 days/).first()).toBeVisible();

    // Location filter updates the URL and the scope line.
    const locationFilter = page.getByRole("combobox", {
      name: "Filter report by location",
    });
    await locationFilter.click();
    await page.getByRole("option", { name: "E2E Dojo", exact: true }).click();
    await page.waitForURL(/location=/);
    const locationId = new URL(page.url()).searchParams.get("location");
    expect(locationId).toBeTruthy();

    // Print hides navigation, tabs, filters and action chrome.
    await page.emulateMedia({ media: "print" });
    await expect(tabs).toBeHidden();
    await expect(
      page.getByRole("link", { name: "Export CSV" }).first(),
    ).toBeHidden();
    await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
    await expect(
      page.getByRole("combobox", { name: "Report date window" }),
    ).toBeHidden();
    await page.emulateMedia({ media: null });
    await expect(tabs).toBeVisible();

    // Revenue tab keeps the location scope and shows the outstanding card.
    await revenueTab.click();
    await page.waitForURL(/tab=revenue/);
    await expect(revenueTab).toHaveAttribute("aria-current", "page");
    expect(new URL(page.url()).searchParams.get("location")).toBe(locationId);
    await expect(
      page.getByRole("heading", { name: "Revenue", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Outstanding balance").first()).toBeVisible();
    await expect(
      page.getByText("Estimated monthly recurring revenue").first(),
    ).toBeVisible();

    const revenueWindow = page.getByRole("combobox", {
      name: "Report date window",
    });
    await expect(revenueWindow).toContainText("Last 6 months");
    await revenueWindow.click();
    await page.getByRole("option", { name: "Last 3 months" }).click();
    await page.waitForURL(/months=3/);
    expect(new URL(page.url()).searchParams.get("tab")).toBe("revenue");
    expect(new URL(page.url()).searchParams.get("location")).toBe(locationId);

    // Celebrations tab shows birthdays and training anniversaries with exports.
    await celebrationsTab.click();
    await page.waitForURL(/tab=celebrations/);
    await expect(celebrationsTab).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("heading", { name: "Birthdays this month" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Training anniversaries" }),
    ).toBeVisible();
    const exportLink = page.getByRole("link", { name: "Export CSV" }).first();
    await expect(exportLink).toHaveAttribute(
      "href",
      /\/api\/reports\/celebrations\?variant=all/,
    );
    const exportHref = await exportLink.getAttribute("href");
    const exportResponse = await page.request.get(exportHref ?? "");
    expect(exportResponse.status()).toBe(200);
    expect(await exportResponse.text()).toContain("Student,Type,Day,Years");
  });

  test("invalid report query params fall back to safe defaults", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto(
      "/reports?tab=bogus&days=999&months=999&location=missing-location",
    );
    await expect(
      page
        .getByRole("navigation", { name: "Report sections" })
        .getByRole("link", { name: /^Attendance/ }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("combobox", { name: "Report date window" }),
    ).toContainText("Last 30 days");
    await expect(
      page.getByRole("combobox", { name: "Filter report by location" }),
    ).toContainText("All locations");
  });
});
