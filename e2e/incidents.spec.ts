import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

const suffix = Date.now().toString(36);
const incidentTitle = `E2E Incident ${suffix}`;

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("incidents", () => {
  test.afterAll(async () => {
    await prisma.incident
      .deleteMany({ where: { title: { contains: incidentTitle } } })
      .catch(() => undefined);
    await prisma.$disconnect();
  });

  test("logs an incident with time, shows summary stats, filters and exports CSV", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/incidents");

    await expect(
      page.getByRole("heading", { name: "Incidents" }),
    ).toBeVisible();
    await expect(page.getByText("Open incidents")).toBeVisible();
    await expect(page.getByText("Severity mix")).toBeVisible();
    await expect(page.getByRole("button", { name: "Print" })).toBeVisible();

    await page.getByRole("button", { name: "Log incident" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator("#incident-reported-by")).toHaveCount(1);
    await expect(dialog.getByLabel("Reported by")).toHaveAttribute(
      "aria-describedby",
      /.+/,
    );
    await dialog.getByLabel("Title").fill(incidentTitle);
    await dialog.getByLabel("Time (optional)").fill("19:42");
    await dialog.getByRole("radio", { name: /Moderate/ }).click();
    await dialog.getByLabel("What happened").fill("E2E test incident body.");
    await dialog.getByLabel("Medical attention was required").check();
    await dialog.getByRole("button", { name: "Log incident" }).click();
    await expect(page.getByText("Incident logged.").first()).toBeVisible();

    // Close the sheet via Done and find the new row with its occurrence time.
    await dialog.getByRole("button", { name: "Done" }).click();
    const row = page
      .getByRole("row", { name: new RegExp(incidentTitle) })
      .first();
    await expect(row).toBeVisible();
    await expect(row.getByText(/19:42/)).toBeVisible();
    await expect(row.getByText("Medical attention")).toBeVisible();

    // Search narrows the list and keeps the filters in the URL.
    await page.getByLabel("Search").fill(incidentTitle);
    await page.getByRole("button", { name: "Filter" }).click();
    await expect(page).toHaveURL(/q=E2E/);
    await expect(
      page.getByRole("row", { name: new RegExp(incidentTitle) }).first(),
    ).toBeVisible();

    // CSV export respects the active filter and contains full fields.
    const exportHref = await page
      .getByRole("link", { name: "Export CSV" })
      .getAttribute("href");
    const response = await page.request.get(exportHref ?? "");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/csv");
    const csv = await response.text();
    expect(csv).toContain(incidentTitle);
    expect(csv).toContain("19:42");
    expect(csv).toContain("E2E test incident body.");

    // Detail page: structured read-only blocks, edit toggle, print and close note.
    await page
      .getByRole("row", { name: new RegExp(incidentTitle) })
      .first()
      .getByRole("link", { name: "View" })
      .click();
    await page.waitForURL("**/incidents/*");
    await expect(page.getByText("What happened")).toBeVisible();
    await expect(page.getByText("Injury & treatment")).toBeVisible();
    await expect(page.getByText("Audit timeline")).toBeVisible();
    await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
    await expect(page.getByText("19:42").first()).toBeVisible();

    await page.getByRole("link", { name: "Edit report" }).click();
    await expect(page).toHaveURL(/edit=1/);
    await expect(
      page.getByRole("button", { name: "Save changes" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "View report" }).click();
    await expect(page).not.toHaveURL(/edit=1/);

    await page.getByRole("button", { name: "Close incident" }).click();
    const closeDialog = page.getByRole("dialog");
    await closeDialog
      .getByLabel("Closing note *")
      .fill("Follow-up complete; guardian notified.");
    await closeDialog.getByRole("button", { name: "Close incident" }).click();
    await expect(page.getByText("Incident closed.").first()).toBeVisible();
    await expect(
      page.getByText("Follow-up complete; guardian notified."),
    ).toBeVisible();
    await expect(
      page.getByText("Incident closed", { exact: true }).first(),
    ).toBeVisible();

    // Closing note is included in the CSV export now that the report is closed.
    const closedExport = await page.request.get(
      `/api/incidents/export?q=${encodeURIComponent(incidentTitle)}`,
    );
    expect(closedExport.status()).toBe(200);
    const closedCsv = await closedExport.text();
    expect(closedCsv).toContain("ClosingNote");
    expect(closedCsv).toContain("Follow-up complete; guardian notified.");

    // Reopen returns the report to the open register and clears the note.
    await page.getByRole("button", { name: "Reopen" }).click();
    await expect(page.getByText("Open", { exact: true }).first()).toBeVisible();
    await expect(
      page.getByText("Follow-up complete; guardian notified."),
    ).toHaveCount(0);
    const reopenedExport = await page.request.get(
      `/api/incidents/export?q=${encodeURIComponent(incidentTitle)}`,
    );
    const reopenedCsv = await reopenedExport.text();
    expect(reopenedCsv).toContain(incidentTitle);
    expect(reopenedCsv).not.toContain("Follow-up complete; guardian notified.");

    // Invalid filter values degrade safely.
    await page.goto("/incidents?status=bogus&severity=bogus&locationId=bogus");
    await expect(page.getByText("Something went wrong")).toHaveCount(0);
    await expect(page.locator("h1").first()).toBeVisible();
  });
});
