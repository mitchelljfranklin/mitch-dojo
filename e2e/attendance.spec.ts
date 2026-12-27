import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

test.describe("attendance", () => {
  test("marks a student from the session attendance sheet", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/classes");
    await page.getByRole("link", { name: "E2E Attend Course" }).first().click();
    await page.waitForURL("**/classes/*");

    // The per-session sheet link in the course's upcoming list — scoped to
    // main content so the sidebar's Attendance entry (the browser) can't win
    await page
      .getByRole("main")
      .getByRole("link", { name: "Mark attendance" })
      .first()
      .click();
    await page.waitForURL("**/sessions/*");

    await expect(page.getByText("E2E Attend Kid")).toBeVisible();

    const statusGroup = page.getByRole("group", {
      name: "Attendance for E2E Attend Kid",
    });
    for (const label of ["Present", "Late", "Excused", "Absent"]) {
      await expect(
        statusGroup.getByRole("button", { name: label }),
      ).toHaveAttribute("aria-pressed", "false");
    }
    await statusGroup.getByRole("button", { name: "Late" }).click();
    await page.getByRole("button", { name: "Save attendance" }).click();
    await expect(page.getByText("Attendance saved.").first()).toBeVisible();
    await page.reload();
    await expect(
      page
        .getByRole("group", { name: "Attendance for E2E Attend Kid" })
        .getByRole("button", { name: "Late" }),
    ).toHaveAttribute("aria-pressed", "true");
    // Leave the sheet ABSENT so the public check-in spec starts unchecked.
    await page
      .getByRole("group", { name: "Attendance for E2E Attend Kid" })
      .getByRole("button", { name: "Absent" })
      .click();
    await page.getByRole("button", { name: "Save attendance" }).click();
    await expect(page.getByText("Attendance saved.").first()).toBeVisible();
    await page.reload();
    await expect(
      page
        .getByRole("group", { name: "Attendance for E2E Attend Kid" })
        .getByRole("button", { name: "Absent" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("attendance browser lists past sessions and opens their sheet", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    // The sidebar's Attendance entry lands on the browser
    await page.getByRole("link", { name: "Attendance" }).first().click();
    await page.waitForURL("**/attendance");
    await expect(
      page.getByRole("heading", { name: "Attendance" }),
    ).toBeVisible();

    // The default window covers past weeks — the E2E course's sessions show
    // with marked/trained counts and open their sheets
    const row = page.getByRole("row", { name: /E2E Attend Course/ }).first();
    await expect(row).toBeVisible();
    await row.getByRole("link", { name: "Mark attendance" }).click();
    await page.waitForURL("**/sessions/*");
    await expect(page.getByText("E2E Attend Kid")).toBeVisible();
  });

  test("session attendance sheet downloads as a real PDF", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    // Reach a sheet through the browser
    await page.goto("/attendance");
    const row = page.getByRole("row", { name: /E2E Attend Course/ }).first();
    await row.getByRole("link", { name: "Mark attendance" }).click();
    await page.waitForURL("**/sessions/*");

    const pdfHref = await page
      .locator('a[href*="/api/sessions/"][href*="attendance-pdf"]')
      .getAttribute("href");
    const pdfResponse = await page.request.get(pdfHref ?? "");
    expect(pdfResponse.status()).toBe(200);
    expect(pdfResponse.headers()["content-type"]).toBe("application/pdf");
    const body = await pdfResponse.body();
    expect(body.subarray(0, 4).toString("latin1")).toBe("%PDF");
  });

  test("public check-in page lists today's class and taps a name", async ({
    page,
  }) => {
    const token = (await readFile("e2e/.checkin-token", "utf8")).trim();

    await page.goto(`/checkin/${token}`);

    await expect(
      page.getByRole("heading", { name: "Check in at E2E Dojo" }),
    ).toBeVisible();
    await expect(page.getByText("E2E Attend Course")).toBeVisible();

    // The chip may already be checked-in (green, disabled) if a previous
    // step of this run checked the kid in — assert the outcome either way.
    const chip = page.getByRole("button", { name: "E2E Attend Kid" });
    await expect(chip).toBeVisible();
    if (await chip.isEnabled()) {
      await chip.click();
    }
    await expect(
      page.getByRole("button", { name: "E2E Attend Kid — Checked in" }),
    ).toBeVisible();
  });

  test("kiosk mode hides the brand chrome and enlarges the roster", async ({
    page,
  }) => {
    const token = (await readFile("e2e/.checkin-token", "utf8")).trim();

    await page.goto(`/checkin/${token}`);
    await expect(
      page.getByRole("heading", { name: "Check in at E2E Dojo" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Kiosk mode" }).click();

    // The toggle persists the mode in the URL (a tablet bookmark keeps it)
    // and drops the brand mark so the roster fills the screen.
    await page.waitForURL("**kiosk=1**");
    await expect(
      page.getByRole("button", { name: "Exit kiosk" }),
    ).toBeVisible();
    await expect(page.getByText("My Dojo", { exact: true })).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Check in at E2E Dojo" }),
    ).toBeVisible();

    // Exiting restores the standard page (brand mark back)
    await page.getByRole("button", { name: "Exit kiosk" }).click();
    await page.waitForURL((url) => !url.searchParams.has("kiosk"));
    await expect(page.getByText("My Dojo", { exact: true })).toBeVisible();
  });
});
