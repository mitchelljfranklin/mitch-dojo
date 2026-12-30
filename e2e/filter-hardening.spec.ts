import { expect, test, type Page } from "@playwright/test";

import { prisma } from "@/lib/prisma";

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
  test.afterAll(async () => {
    await prisma.$disconnect();
  });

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

  test("attendance scope and needs-marking links keep date filters", async ({
    page,
  }) => {
    await signIn(page);
    const course = await prisma.course.findFirst({
      where: { name: "E2E Attend Course" },
      select: { id: true },
    });
    expect(course).not.toBeNull();

    await page.goto(
      `/attendance?courseId=${course!.id}&from=2026-01-01&to=2026-01-31&status=SCHEDULED`,
    );
    const clearScope = page.getByRole("link", { name: "Clear course scope" });
    const clearScopeHref = (await clearScope.getAttribute("href")) ?? "";
    const clearScopeParams = new URL(clearScopeHref, "http://localhost")
      .searchParams;
    expect(clearScopeParams.get("courseId")).toBeNull();
    expect(clearScopeParams.get("from")).toBe("2026-01-01");
    expect(clearScopeParams.get("to")).toBe("2026-01-31");
    expect(clearScopeParams.get("status")).toBe("SCHEDULED");

    await clearScope.click();
    await expect(page).not.toHaveURL(/courseId=/);
    await expect(page.locator("#attendance-from")).toHaveValue("2026-01-01");
    await expect(page.locator("#attendance-to")).toHaveValue("2026-01-31");

    await page.goto(
      "/attendance?needsMarking=1&from=2026-01-01&to=2026-01-31&status=SCHEDULED",
    );
    const clearNeedsMarking = page.getByRole("link", { name: "Clear filter" });
    const clearNeedsMarkingHref =
      (await clearNeedsMarking.getAttribute("href")) ?? "";
    const clearNeedsMarkingParams = new URL(
      clearNeedsMarkingHref,
      "http://localhost",
    ).searchParams;
    expect(clearNeedsMarkingParams.get("needsMarking")).toBeNull();
    expect(clearNeedsMarkingParams.get("from")).toBe("2026-01-01");
    expect(clearNeedsMarkingParams.get("to")).toBe("2026-01-31");
    expect(clearNeedsMarkingParams.get("status")).toBe("SCHEDULED");

    await clearNeedsMarking.click();
    await expect(page).not.toHaveURL(/needsMarking=/);
    await expect(page.locator("#attendance-from")).toHaveValue("2026-01-01");
    await expect(page.locator("#attendance-to")).toHaveValue("2026-01-31");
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

  test("student segment chips keep the active status filter", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/students?status=ACTIVE");
    const segments = page.getByRole("group", { name: "Student segments" });

    const trialChip = segments.getByRole("link", { name: /^Trial/ });
    await expect(trialChip).toHaveAttribute("href", /status=ACTIVE/);
    await trialChip.click();
    await expect(page).toHaveURL(/status=ACTIVE/);
    await expect(page).toHaveURL(/segment=trial/);
    await expect(page.locator("#status")).toContainText("Active");

    const allChip = segments.getByRole("link", { name: /^All/ });
    await expect(allChip).toHaveAttribute("href", /status=ACTIVE/);
    await allChip.click();
    await expect(page).toHaveURL(/status=ACTIVE/);
    await expect(page).not.toHaveURL(/segment=/);
    await expect(page.locator("#status")).toContainText("Active");
  });

  test("an unknown student segment falls back to all students", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/students?segment=not-a-segment");

    await expectPageRendered(page);
    await expect(page.getByText("E2E Attend Kid").first()).toBeVisible();
  });

  test("an unknown incident filter combination degrades safely", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/incidents?status=bogus&severity=bogus&locationId=bogus");

    await expectPageRendered(page);
  });

  test("out-of-range list pages redirect to the last valid page", async ({
    page,
  }) => {
    await signIn(page);

    await page.goto("/students?page=999&status=ACTIVE");
    await expect(page).not.toHaveURL(/page=999/);
    await expect(page).toHaveURL(/status=ACTIVE/);
    await expect(page.locator("table")).toBeVisible();
    await expect(
      page.getByText(/Showing \d+–\d+ of \d+ students/),
    ).toBeVisible();
    await expect(page.getByText("No students yet")).toHaveCount(0);
    await expect(
      page.getByText("No students match the selected filters."),
    ).toHaveCount(0);

    await page.goto("/classes?page=999");
    await expect(page).not.toHaveURL(/page=999/);
    await expect(page.getByText("No courses yet")).toHaveCount(0);
    await expect(
      page.getByText("No courses match the selected filters."),
    ).toHaveCount(0);

    await page.goto("/memberships/invoices?page=999");
    await expect(page).not.toHaveURL(/page=999/);

    await page.goto("/attendance?page=999");
    await expect(page).not.toHaveURL(/page=999/);
    await expect(page.getByText("No sessions in this window")).toHaveCount(0);
  });

  test("out-of-range admin log pages redirect and clamp their summary", async ({
    page,
  }) => {
    await signIn(page);

    await page.goto("/admin/audit?auditPage=999&auditPageSize=10");
    await expect(page).not.toHaveURL(/auditPage=999/);
    await expect(page).toHaveURL(/auditPageSize=10/);
    await expect(page.getByText(/Page 999/)).toHaveCount(0);

    await page.goto("/admin/email-log?emailLogPage=999");
    await expect(page).not.toHaveURL(/emailLogPage=999/);
    await expect(page.getByText(/Page 999/)).toHaveCount(0);
  });

  test("repeated query parameters use the first value and never crash", async ({
    page,
  }) => {
    await signIn(page);
    for (const path of [
      "/compliance?q=a&q=b",
      "/students?query=a&query=b",
      "/students/households?q=a&q=b",
      "/incidents?q=a&q=b&status=bogus&status=OPEN",
      "/memberships/invoices?q=a&q=b",
      "/classes?query=a&query=b",
      "/admin/email-log?emailStatus=SENT&emailStatus=FAILED&emailType=a&emailType=b",
      "/students?page=1&page=2&locationId=a&locationId=b",
    ]) {
      await page.goto(path);
      await expectPageRendered(page);
    }
    await page.goto("/students?query=alpha&query=beta");
    await expect(page.locator("#query")).toHaveValue("alpha");
    await page.goto("/attendance?course=Karate&course=Judo");
    await expect(page.locator("#attendance-course")).toHaveValue("Karate");
  });

  test("student CSV export never falls back to all for empty ids", async ({
    page,
  }) => {
    await signIn(page);
    const emptyIds = await page.request.get("/api/students/export?ids=");
    expect(emptyIds.status()).toBe(400);
    const blankIds = await page.request.get("/api/students/export?ids=%20");
    expect(blankIds.status()).toBe(400);
  });

  test("client list search stays in sync with the URL", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/locations?q=main");
    const search = page.locator("#locations-search");
    await expect(search).toHaveValue("main");

    await search.fill("no-such-location");
    await expect(page).toHaveURL(/q=no-such-location/);

    await search.fill("");
    await expect(page).not.toHaveURL(/q=/);
    await expect(search).toHaveValue("");
  });

  test("auto-submit filter select follows a soft URL navigation", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/attendance?status=SCHEDULED");
    const statusSelect = page.locator("#attendance-status");
    await expect(statusSelect).toContainText("Scheduled");

    await page.getByRole("link", { name: "Clear" }).click();

    await expect(page).toHaveURL(/\/attendance$/);
    await expect(statusSelect).toContainText("All statuses");
    await expect(page).not.toHaveURL(/ALL|__all__/);
  });

  test("manager sheet close returns focus to its trigger", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/locations");
    const trigger = page.getByRole("button", { name: "New location" });

    await trigger.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  });
});
