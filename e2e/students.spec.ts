import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("students", () => {
  test("creates a location and a student, then finds them in the list", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    // Create a dedicated e2e location via Admin → Locations
    await page.getByRole("link", { name: "Admin" }).first().click();
    await page.waitForURL("**/admin**");
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Locations" }).first().click();
    await page.waitForURL("**/admin/locations**");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "New location" }).click();
    await page.getByLabel(/^Name/).fill("E2E Dojo Two");
    await page.getByRole("button", { name: "Create location" }).click();
    await expect(page.getByText("Location created.")).toBeVisible();

    // Create a student assigned to the new location and the E2E Karate
    // discipline (disciplines are required, at least one)
    await page.goto("/students/new");
    await page.getByLabel("First name").fill("E2E");
    await page.getByLabel("Last name").fill("Student");
    await page.getByRole("checkbox", { name: "E2E Dojo Two" }).click();
    await page.getByRole("checkbox", { name: "E2E Karate" }).click();
    await page.getByLabel("Primary (home) dojo").selectOption({
      label: "E2E Dojo Two",
    });
    await page.getByRole("button", { name: "Create student" }).click();

    await page.waitForURL("**/students/*");
    await expect(
      page.getByRole("heading", { name: "E2E Student" }),
    ).toBeVisible();
    await expect(page.getByText("E2E Dojo Two (home)")).toBeVisible();

    // The list shows the new student with their home dojo
    await page.goto("/students");
    await expect(page.getByText("E2E Student").first()).toBeVisible();
  });

  test("student report card downloads as a real PDF", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    // Open the created student from the list
    await page.goto("/students");
    await page.getByText("E2E Student").first().click();
    await page.waitForURL("**/students/*");

    const pdfHref = await page
      .locator('a[href*="/api/students/"][href*="report-card"]')
      .getAttribute("href");
    const pdfResponse = await page.request.get(pdfHref ?? "");
    expect(pdfResponse.status()).toBe(200);
    expect(pdfResponse.headers()["content-type"]).toBe("application/pdf");
    const body = await pdfResponse.body();
    expect(body.subarray(0, 4).toString("latin1")).toBe("%PDF");
  });

  test("bulk status change updates all selected students", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/students");
    // Select the two known e2e students (their rows carry their names)
    await page
      .getByRole("checkbox", { name: "Select E2E Student" })
      .setChecked(true);
    await page
      .getByRole("checkbox", { name: "Select E2E Attend Kid" })
      .setChecked(true);
    await expect(page.getByText("2 selected")).toBeVisible();

    // Set both to TRIAL, verify, then restore ACTIVE
    await page.getByLabel("Status to apply").selectOption("TRIAL");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(
      page.getByText(/Set 2 students to Trial/).first(),
    ).toBeVisible();

    const studentRow = page.getByRole("row", { name: /E2E Student/ }).first();
    const kidRow = page.getByRole("row", { name: /E2E Attend Kid/ }).first();
    await expect(studentRow.getByText("Trial", { exact: true })).toBeVisible();
    await expect(kidRow.getByText("Trial", { exact: true })).toBeVisible();

    await page
      .getByRole("checkbox", { name: "Select E2E Student" })
      .setChecked(true);
    await page
      .getByRole("checkbox", { name: "Select E2E Attend Kid" })
      .setChecked(true);
    await page.getByLabel("Status to apply").selectOption("ACTIVE");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(
      page.getByText(/Set 2 students to Active/).first(),
    ).toBeVisible();
  });

  test("filters students by status", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/students?status=ALUMNI");
    await expect(
      page.getByText("No students match the selected filters."),
    ).toBeVisible();
  });

  test("searching after a filter reset never submits the placeholder value", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    // Typing a search term and submitting the form must not send the select's
    // "__all__" display sentinel as a filter value: Prisma rejects it and the
    // whole page 500s.
    await page.goto("/students");
    await page.getByLabel("Search").fill("E2E");
    await page.getByRole("button", { name: "Filter" }).click();

    // The global setup always seeds this student, so the assertion also holds
    // when this spec runs on its own with --grep.
    await expect(page.getByText("E2E Attend Kid").first()).toBeVisible();
    await expect(page).not.toHaveURL(/__all__/);
  });

  test("student record tabs are deep-linkable and keep alerts visible", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/students");
    await page.getByText("E2E Student").first().click();
    await page.waitForURL("**/students/*");

    const baseUrl = page.url().split("?")[0]!;
    const mainContent = page.locator("#main-content");
    await expect(
      mainContent.getByRole("link", { name: /^Agreements/ }),
    ).toBeVisible();
    await mainContent.getByRole("link", { name: /^Belts/ }).click();
    await expect(page).toHaveURL(/tab=belts/);
    await page.goto(`${baseUrl}?tab=attendance`);
    await expect(
      mainContent.getByRole("link", { name: /^Attendance/ }),
    ).toHaveAttribute("aria-current", "page");
    // Medical card stays in the rail on every tab for an admin.
    await expect(page.getByText("Health & medical")).toBeVisible();
  });

  test("segment chips update the URL and selected rows export as CSV", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/students");
    const activeChip = page
      .getByRole("group", { name: "Student segments" })
      .getByRole("link", { name: /^Active/ });
    await activeChip.click();
    await expect(page).toHaveURL(/segment=active/);
    await expect(page.getByText("E2E Attend Kid").first()).toBeVisible();

    await page
      .getByRole("checkbox", { name: "Select E2E Student" })
      .setChecked(true);
    const exportLink = page.getByRole("link", { name: "Export selected" });
    await expect(exportLink).toBeVisible();
    const href = await exportLink.getAttribute("href");
    const csvResponse = await page.request.get(href ?? "");
    expect(csvResponse.status()).toBe(200);
    expect(csvResponse.headers()["content-type"]).toContain("text/csv");
    const csv = await csvResponse.text();
    expect(csv).toContain("E2E");
    expect(csv).not.toContain("E2E Attend Kid");
  });

  test("edit form saves and returns to the student record with the change", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    // The attendance kid trains E2E Karate only (global-setup). Add Jujitsu
    // and an address, save, and land back on the record.
    await page.goto("/students");
    await page.getByText("E2E Attend Kid").first().click();
    await page.waitForURL("**/students/*");
    await page.getByRole("link", { name: "Edit", exact: true }).first().click();
    await page.waitForURL("**/students/*/edit");

    await page.getByRole("checkbox", { name: "Jujitsu", exact: true }).check();
    await page.getByLabel("Street address").fill("12 Dojo Lane");
    await page.getByLabel("City", { exact: true }).fill("Testville");
    await page.getByLabel("State / Region / Province").fill("Test Region");
    await page.getByLabel("Postcode").fill("TE5 7ER");
    await page.getByLabel("Country").selectOption({ label: "Australia" });
    await page.getByRole("button", { name: "Save changes" }).click();

    // Successful save redirects straight to the display page.
    await page.waitForURL("**/students/*");
    await expect(page.getByText("Student updated.")).toBeVisible();
    await expect(
      page.getByText("Jujitsu", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText(
        "12 Dojo Lane, Testville, Test Region, TE5 7ER, Australia",
      ),
    ).toBeVisible();
  });

  test("edit photo controls show, replace and remove the current photo", async ({
    page,
  }) => {
    await signIn(page);
    const pngPath = join(tmpdir(), "mitch-dojo-student-photo.png");
    await writeFile(
      pngPath,
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    );

    await page.goto("/students");
    await page.getByText("E2E Student").first().click();
    await page.waitForURL("**/students/*");
    const studentUrl = page.url();
    const studentPath = new URL(studentUrl).pathname;
    const studentUrlPattern = new RegExp(
      `${studentPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\?|$)`,
    );
    await page.getByRole("link", { name: "Edit", exact: true }).first().click();
    await page.waitForURL("**/students/*/edit");
    await page.locator("#photoFile").setInputFiles(pngPath);
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.waitForURL(studentUrlPattern);
    await expect(page.getByRole("img", { name: "E2E Student" })).toBeVisible();

    await page.getByRole("link", { name: "Edit", exact: true }).first().click();
    await page.waitForURL("**/students/*/edit");
    await expect(
      page.getByRole("img", { name: "Student photo" }),
    ).toBeVisible();
    await expect(page.getByLabel("Replace photo")).toBeVisible();
    await page.getByRole("button", { name: "Remove photo" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Remove photo" })
      .click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.waitForURL(studentUrlPattern);
    await expect(page.getByRole("img", { name: "E2E Student" })).toHaveCount(0);
  });

  test("inline household creation keeps in-progress student form entries", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/students/new");
    await page.getByLabel("First name").fill("Inline");
    await page.getByLabel("Last name").fill("Household Kid");
    await page.getByRole("button", { name: "New household" }).click();
    const dialog = page.getByRole("dialog");
    const householdName = `Inline Family ${Date.now().toString(36)}`;
    await dialog.getByLabel("Household name *").fill(householdName);
    await dialog.getByRole("button", { name: "Create household" }).click();
    await expect(page.getByText("Household created.").first()).toBeVisible();
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(page.getByLabel("First name")).toHaveValue("Inline");
    await expect(page.getByLabel("Last name")).toHaveValue("Household Kid");
    await expect(page.locator("#householdId option:checked")).toContainText(
      householdName,
    );
  });
});
