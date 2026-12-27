import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

const E2E_PLAN_NAME = "E2E Monthly Membership";

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("memberships", () => {
  test("creates a plan, enrolls a student, bills, and records a payment", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    // --- create a recurring plan (create once — it persists across runs) ---
    await page.goto("/memberships");
    const existingPlan = page.getByText(E2E_PLAN_NAME).first();
    if (!(await existingPlan.isVisible().catch(() => false))) {
      await page.getByRole("button", { name: "New plan" }).click();
      await page.getByLabel("Name").fill(E2E_PLAN_NAME);
      await page.getByLabel("Billing period").click();
      await page.getByRole("option", { name: "Monthly" }).click();
      await page.getByLabel(/Price/).fill("50.00");
      await page.getByRole("button", { name: "Create plan" }).click();
      await expect(page.getByText("Plan created.").first()).toBeVisible();
      await page.getByRole("button", { name: "Done" }).click({ force: true });
    }

    await expect(page.getByText(E2E_PLAN_NAME).first()).toBeVisible();

    // Enroll the e2e student from their record. On re-runs the student is
    // already enrolled — enrollment outcome is idempotent via the sheet.
    await page.goto("/students");
    await page.getByText("E2E Attend Kid").first().click();
    await page.waitForURL("**/students/*");
    await expect(page.getByText("Memberships").first()).toBeVisible();

    const attendKid = await prisma.student.findFirst({
      where: { firstName: "E2E", lastName: "Attend Kid" },
      select: { id: true },
    });
    const plan = await prisma.membershipPlan.findFirst({
      where: { name: E2E_PLAN_NAME },
      select: { id: true },
    });
    const existingEnrollment =
      attendKid && plan
        ? await prisma.enrollment.findFirst({
            where: {
              studentId: attendKid.id,
              planId: plan.id,
              status: "ACTIVE",
            },
            select: { id: true },
          })
        : null;
    if (!existingEnrollment) {
      await page.getByRole("button", { name: "Enroll in plan" }).click();
      await page.getByRole("combobox", { name: "Plan" }).click();
      await page.getByRole("option", { name: E2E_PLAN_NAME }).click();
      await expect(
        page.getByText(/The next invoice date is set to/),
      ).toBeVisible();
      await expect(
        page.getByText(/When the billing run generates it/),
      ).toBeVisible();
      await page.getByRole("button", { name: "Enroll", exact: true }).click();
      await expect(page.getByText("Member enrolled.").first()).toBeVisible();
      await page.getByRole("button", { name: "Done" }).click({ force: true });
      await expect(page.getByText("Since", { exact: false })).toBeVisible();
    }

    // Bill the plan manually via the sidebar's direct Invoices route,
    // tagged to the E2E Dojo location. The created
    // invoice number is captured from the toast so later assertions target
    // THIS invoice, not whichever one sorts first.
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "Invoices" }).first().click();
    await page.waitForURL("**/memberships/invoices");
    await page.getByRole("button", { name: "New invoice" }).click();
    await page.getByRole("combobox", { name: "Student" }).click();
    await page.getByRole("option", { name: "E2E Attend Kid" }).click();
    await page.getByRole("combobox", { name: "Plan" }).click();
    await page.getByRole("option", { name: E2E_PLAN_NAME }).click();
    await page.getByRole("combobox", { name: "Location" }).click();
    await page.getByRole("option", { name: "E2E Dojo", exact: true }).click();
    await page.getByRole("button", { name: "Create invoice" }).click();
    const createdToast = await page
      .getByText(/Invoice #\d+ created\./)
      .first()
      .textContent();
    const invoiceNumber = createdToast?.match(/#(\d+)/)?.[1];
    await page.getByRole("button", { name: "Done" }).click({ force: true });

    // Open the captured invoice via its number link and record the full
    // payment
    await page
      .getByRole("link", { name: `#${invoiceNumber}`, exact: true })
      .click();
    await expect(page.getByText("Billed to")).toBeVisible();
    await expect(page.getByText("Location: E2E Dojo")).toBeVisible();

    // The invoice PDF is a real server-rendered download (page.request
    // shares the browser session's auth cookie)
    const pdfHref = await page
      .locator('a[href*="/api/invoices/"][href*="/pdf"]')
      .getAttribute("href");
    const pdfResponse = await page.request.get(pdfHref ?? "");
    expect(pdfResponse.status()).toBe(200);
    expect(pdfResponse.headers()["content-type"]).toBe("application/pdf");
    const body = await pdfResponse.body();
    expect(body.subarray(0, 4).toString("latin1")).toBe("%PDF");

    await page.getByRole("button", { name: "Record payment" }).click();
    const paymentDialog = page.getByRole("dialog");
    await expect(
      paymentDialog.getByRole("radio", { name: "Cash" }),
    ).toBeChecked();
    await paymentDialog.getByText("Bank transfer", { exact: true }).click();
    await expect(
      paymentDialog.getByRole("radio", { name: "Bank transfer" }),
    ).toBeChecked();
    await expect(paymentDialog.getByLabel("Reference *")).toBeVisible();
    await paymentDialog.getByText("Cash", { exact: true }).click();
    await expect(
      paymentDialog.getByRole("radio", { name: "Cash" }),
    ).toBeChecked();
    // The sheet's submit shares its name with the page-level button — scope
    // to the dialog so the click cannot race the sheet's mount.
    await paymentDialog
      .getByRole("button", { name: /Record .*payment/ })
      .click();
    await expect(page.getByText("Payment recorded.").first()).toBeVisible();
    // Recording the final payment flips the invoice to PAID — the page
    // refresh then unmounts the sheet itself (no Done step needed).
    await expect(page.getByText("Paid", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Payments", { exact: true })).toBeVisible();

    // The plan list shows one active member (scoped to this test's plan —
    // parallel specs create their own plans with their own counts)
    await page.goto("/memberships");
    await expect(
      page
        .getByRole("row", { name: /E2E Monthly Membership/ })
        .getByText("1", { exact: true }),
    ).toBeVisible();
  });

  test("new invoice due date tracks the issue date until manually edited", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/memberships/invoices");
    await page.getByRole("button", { name: "New invoice" }).click();
    const dialog = page.getByRole("dialog");
    const issue = dialog.locator("#invoice-issue");
    const due = dialog.locator("#invoice-due");

    await issue.fill("2026-03-10");
    const initialDue = await due.inputValue();
    expect(initialDue).not.toBe("");
    const nextDay = new Date(`${initialDue}T00:00:00.000Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const expectedNextDue = nextDay.toISOString().slice(0, 10);

    await issue.fill("2026-03-11");
    await expect(due).toHaveValue(expectedNextDue);

    await due.fill("2026-04-01");
    await issue.fill("2026-03-12");
    await expect(due).toHaveValue("2026-04-01");
  });

  test("single and bulk invoice reminders report unconfigured SMTP safely", async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const number = 1_000_000 + Math.floor(Math.random() * 1_000_000_000);
    const student = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `Reminder ${suffix}`,
        email: `reminder-${suffix}@example.test`,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    const invoice = await prisma.invoice.create({
      data: {
        number,
        studentId: student.id,
        status: "OPEN",
        issueDate: new Date(),
        dueDate: new Date(Date.now() + 7 * 86_400_000),
        items: {
          create: {
            description: "E2E reminder invoice",
            quantity: 1,
            unitPriceCents: 2500,
          },
        },
      },
      select: { id: true, number: true },
    });

    try {
      await signIn(page);
      await page.goto("/memberships/invoices?status=OPEN");
      const row = page
        .getByRole("row")
        .filter({ hasText: `#${invoice.number}` })
        .first();
      await expect(row).toBeVisible();

      await row.getByRole("button", { name: "Send reminder" }).click();
      await expect(
        page
          .getByText(
            /SMTP is not configured\. Set it up in Admin → Email first\./,
          )
          .first(),
      ).toBeVisible();

      const checkbox = row.getByRole("checkbox", {
        name: `Select invoice ${invoice.number}`,
      });
      await checkbox.click();
      await expect(
        page.getByText("1 invoice selected", { exact: true }),
      ).toBeVisible();
      const selectionBar = page
        .getByText("1 invoice selected", { exact: true })
        .locator("xpath=ancestor::div[contains(@class,'sticky')][1]");
      await expect(
        selectionBar.getByRole("button", { name: "Send reminder" }),
      ).toBeVisible();
      await selectionBar.getByRole("button", { name: "Send reminder" }).click();
      await expect(
        page
          .getByText(
            /SMTP is not configured\. Set it up in Admin → Email first\./,
          )
          .first(),
      ).toBeVisible();
    } finally {
      await prisma.invoice
        .deleteMany({ where: { id: invoice.id } })
        .catch(() => undefined);
      await prisma.student
        .deleteMany({ where: { id: student.id } })
        .catch(() => undefined);
    }
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
