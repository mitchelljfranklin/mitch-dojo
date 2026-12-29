import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

// Hydration of the heavy admin pages finishes after network idle —
// clicking earlier hits a pre-hydration native submit that loses the
// client-side action entirely.
async function waitAdminInteractive(page: import("@playwright/test").Page) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1_500);
}

test.describe("communication settings", () => {
  test.afterAll(async () => {
    await prisma.appSetting
      .deleteMany({
        where: {
          OR: [
            { category: "communications" },
            { key: { startsWith: "communications." } },
            { category: "email.template" },
            { key: { startsWith: "email.template." } },
          ],
        },
      })
      .catch(() => undefined);
    await prisma.$disconnect();
  });

  test("saves reminder toggles on the Communication page", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/communications");
    await waitAdminInteractive(page);
    await expect(
      page.getByText("Communication", { exact: true }).first(),
    ).toBeVisible();

    // Toggle birthday emails off and save
    await page
      .getByRole("checkbox", { name: /Enable birthday emails/ })
      .uncheck();
    await page
      .getByRole("button", { name: "Save communication settings" })
      .click();
    await expect(
      page.getByText("Communication settings saved.").first(),
    ).toBeVisible();

    // Toggle it back on so other runs start from the default
    await page
      .getByRole("checkbox", { name: /Enable birthday emails/ })
      .check();
    await page
      .getByRole("button", { name: "Save communication settings" })
      .click();
    await expect(
      page.getByText("Communication settings saved.").first(),
    ).toBeVisible();
  });

  test("saves email templates on the Templates page", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/templates");
    await waitAdminInteractive(page);
    await expect(page.getByText("Email templates").first()).toBeVisible();

    const customSubject = "E2E Class Reminder Subject";
    await page.getByLabel("Class reminder subject").fill(customSubject);
    await page.getByRole("button", { name: "Save email templates" }).click();
    // The toast appears only after the action resolves — the DB row is
    // written by then. Reload to verify durably (and to drop any pending
    // client remount from the refresh).
    await expect(
      page.getByText("Email templates saved.").first(),
    ).toBeVisible();
    await page.goto("/admin/templates");
    await waitAdminInteractive(page);
    await expect(page.getByLabel("Class reminder subject")).toHaveValue(
      customSubject,
    );

    // Restore the default so later tests see the default template. A fresh
    // navigation between saves avoids the post-save remount wiping the fill.
    await page.goto("/admin/templates");
    await waitAdminInteractive(page);
    await page
      .getByLabel("Class reminder subject")
      .fill("Class reminder: {{className}}");
    await page.getByRole("button", { name: "Save email templates" }).click();
    await expect(
      page.getByText("Email templates saved.").first(),
    ).toBeVisible();
    await page.goto("/admin/templates");
    await waitAdminInteractive(page);
    await expect(page.getByLabel("Class reminder subject")).toHaveValue(
      "Class reminder: {{className}}",
    );
  });

  test("templates screen groups templates by occasion and inserts token chips", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/templates");
    await waitAdminInteractive(page);
    await expect(
      page.getByRole("button", { name: "Verification reminder" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Verification reminder" }).click();
    const subjectInput = page.getByLabel("Verification reminder subject");
    await expect(subjectInput).toBeVisible();
    await subjectInput.click();
    await expect(page.getByText("Inserting into: Subject")).toBeVisible();
    await page.getByRole("button", { name: "{{trainerName}}" }).click();
    await expect(subjectInput).toHaveValue(/trainerName/);
    await expect(page.getByText("Live sample preview")).toBeVisible();
  });

  test("sample send without SMTP lands a FAILED row in the email log", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/templates");
    await waitAdminInteractive(page);
    await page.getByLabel("Recipient").fill("sample@dojo.test");
    await page.getByRole("button", { name: "Send sample" }).click();
    // Either toast means the action resolved (and the log row was written
    // in the same transaction path) — navigating earlier can abort the POST.
    await expect(
      page.getByText(/Sample email sent\.|Send failed/).first(),
    ).toBeVisible();

    // The test database has no SMTP, so the send must fail — the durable
    // record is a FAILED row in the email log (client toasts are transient).
    await page.goto("/admin/email-log");
    await expect(
      page.getByText("Email log", { exact: true }).first(),
    ).toBeVisible();
    const failedRow = page
      .getByRole("row", { name: /Class reminder: Sample Class/ })
      .filter({ hasText: "Failed" })
      .first();
    await expect(failedRow).toBeVisible();
  });

  test("email log retry re-runs the failed send", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/templates");
    await waitAdminInteractive(page);
    await page.getByLabel("Recipient").fill("sample@dojo.test");
    await page.getByRole("button", { name: "Send sample" }).click();
    // Wait for the action to resolve before navigating — an early goto
    // can abort the POST and leave no log row to retry.
    await expect(
      page.getByText(/Sample email sent\.|Send failed/).first(),
    ).toBeVisible();

    await page.goto("/admin/email-log");
    await waitAdminInteractive(page);
    const failedRow = page
      .getByRole("row", { name: /Class reminder: Sample Class/ })
      .filter({ hasText: "Failed" })
      .first();
    await expect(failedRow).toBeVisible();

    // Retry: still fails without SMTP, but the action runs, the log row is
    // reused (status flips in place), and the retry is audit-logged.
    await failedRow.getByRole("button", { name: "Retry" }).click();
    await expect(
      page
        .getByRole("row", { name: /Class reminder: Sample Class/ })
        .filter({ hasText: "Failed" })
        .first(),
    ).toBeVisible();
  });

  test("email log tabs update the URL and rows expand details", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/email-log");
    await waitAdminInteractive(page);

    // Status tabs replace the old select — the URL must carry the canonical
    // emailStatus param and the active tab is marked current.
    await page.getByRole("link", { name: /^Failed/ }).click();
    await page.waitForURL(/emailStatus=FAILED/);
    expect(new URL(page.url()).searchParams.get("emailStatus")).toBe("FAILED");
    await expect(page.getByRole("link", { name: /^Failed/ })).toHaveAttribute(
      "aria-current",
      "page",
    );

    // Expand the first row's details to see the log entry fields.
    const expandToggle = page
      .getByRole("button", { name: /^Show details for/ })
      .first();
    if ((await expandToggle.count()) > 0) {
      await expandToggle.click();
      await expect(page.getByText("Dedup key").first()).toBeVisible();
      await expect(page.getByText("Full error").first()).toBeVisible();
    }
  });
});

test.describe("campaigns", () => {
  test("composes a campaign in three steps, previews tokens, and saves a draft", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/campaigns");
    await waitAdminInteractive(page);
    await expect(
      page.getByRole("heading", { name: "Campaigns" }).first(),
    ).toBeVisible();

    await expect(
      page.getByRole("link", { name: "Templates" }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Email log" }).first(),
    ).toBeVisible();

    await page
      .getByRole("radio", { name: /Members with an overdue balance/ })
      .click();
    await page.getByRole("button", { name: "Next: content" }).click();

    const subject = `E2E campaign ${Date.now()}`;
    await page.getByLabel("Subject").fill(subject);
    await page
      .getByLabel("Message")
      .fill("Hi {{studentName}}, see you at {{locationName}} — {{appName}}");
    await page.getByRole("button", { name: "{{studentName}}" }).click();
    await expect(page.getByText("Email preview")).toBeVisible();
    await expect(page.getByText(/From:/)).toBeVisible();

    await page.getByRole("button", { name: "Next: review" }).click();
    await expect(
      page.getByText("Audience is frozen when the campaign is submitted."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(
      page
        .getByText("Draft saved — queue it from Recent campaigns when ready.")
        .first(),
    ).toBeVisible();

    await page.goto("/admin/campaigns");
    await waitAdminInteractive(page);
    const row = page.getByRole("row", { name: new RegExp(subject) });
    await expect(row).toBeVisible();
    await expect(row.getByText("Draft", { exact: true })).toBeVisible();
    await row.getByRole("link", { name: "View" }).click();
    await expect(
      page.getByText(
        "These recipients will be emailed once the draft is queued.",
      ),
    ).toBeVisible();
  });
});
