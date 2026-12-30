import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";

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
    // Verify Absent saves too, then clear the row for the public check-in
    // spec. The kiosk no longer overwrites a staff mark (ABSENT stays
    // protected), so the check-in spec must start from no attendance row.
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

    const kid = await prisma.student.findFirst({
      where: { firstName: "E2E", lastName: "Attend Kid" },
      select: { id: true },
    });
    if (kid) {
      await prisma.attendance.deleteMany({
        where: {
          studentId: kid.id,
          session: { course: { name: "E2E Attend Course" } },
        },
      });
    }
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

  test("saves session notes, persists them across reload, and keeps the PDF downloadable", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    const note = `E2E session note ${Date.now().toString(36)}`;
    let sessionId = "";

    try {
      await page.goto("/attendance");
      const row = page.getByRole("row", { name: /E2E Attend Course/ }).first();
      await row.getByRole("link", { name: "Mark attendance" }).click();
      await page.waitForURL("**/sessions/*");
      sessionId = new URL(page.url()).pathname.split("/").pop() ?? "";

      const notesField = page.getByLabel("Session notes");
      await notesField.fill(note);
      await page.getByRole("button", { name: "Save attendance" }).click();
      await expect(page.getByText("Attendance saved.").first()).toBeVisible();

      await page.reload();
      await expect(page.getByLabel("Session notes")).toHaveValue(note);
      const stored = await prisma.classSession.findUnique({
        where: { id: sessionId },
        select: { notes: true },
      });
      expect(stored?.notes).toBe(note);

      const pdfHref = await page
        .locator('a[href*="/api/sessions/"][href*="attendance-pdf"]')
        .getAttribute("href");
      const pdfResponse = await page.request.get(pdfHref ?? "");
      expect(pdfResponse.status()).toBe(200);
      expect(pdfResponse.headers()["content-type"]).toBe("application/pdf");
      const body = await pdfResponse.body();
      expect(body.subarray(0, 4).toString("latin1")).toBe("%PDF");
    } finally {
      if (sessionId) {
        await prisma.classSession
          .update({ where: { id: sessionId }, data: { notes: null } })
          .catch(() => undefined);
      }
    }
  });

  test("public check-in page lists today's class and taps a name", async ({
    page,
  }) => {
    const token = (await readFile("e2e/.checkin-token", "utf8")).trim();

    // Ensure this spec starts from no attendance row: staff ABSENT/EXCUSED
    // marks are protected from kiosk overwrite by design.
    const kid = await prisma.student.findFirst({
      where: { firstName: "E2E", lastName: "Attend Kid" },
      select: { id: true },
    });
    if (kid) {
      await prisma.attendance.deleteMany({
        where: {
          studentId: kid.id,
          session: { course: { name: "E2E Attend Course" } },
        },
      });
    }

    await page.goto(`/checkin/${token}`);

    await expect(
      page.getByRole("heading", { name: "Check in at E2E Dojo" }),
    ).toBeVisible();
    await expect(page.locator("#main-content")).toHaveClass(/max-w-3xl/);
    await expect(page.getByText("E2E Attend Course")).toBeVisible();

    const chip = page.getByRole("button", { name: "E2E Attend Kid" });
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(
      page.getByRole("button", { name: "E2E Attend Kid \u2014 Checked in" }),
    ).toBeVisible();
    // Wait for the server action to commit before reloading (the optimistic
    // state appears instantly and a reload would otherwise abort the POST).
    await expect
      .poll(async () => {
        if (!kid) return 0;
        return prisma.attendance.count({
          where: {
            studentId: kid.id,
            session: { course: { name: "E2E Attend Course" } },
          },
        });
      })
      .toBe(1);

    // Reload shows the persisted checked-in state with a real timestamp.
    await page.reload();
    await expect(
      page.getByRole("button", { name: "E2E Attend Kid \u2014 Checked in" }),
    ).toBeVisible();
  });

  test("reconciles optimistic check-in overrides with fresh server props", async ({
    page,
  }) => {
    const token = (await readFile("e2e/.checkin-token", "utf8")).trim();
    const kid = await prisma.student.findFirst({
      where: { firstName: "E2E", lastName: "Attend Kid" },
      select: { id: true },
    });
    if (!kid) throw new Error("Missing E2E Attend Kid student");
    const deleteAttendance = () =>
      prisma.attendance.deleteMany({
        where: {
          studentId: kid.id,
          session: { course: { name: "E2E Attend Course" } },
        },
      });

    await deleteAttendance();
    try {
      await page.goto(`/checkin/${token}`);
      await page.getByRole("button", { name: "E2E Attend Kid" }).click();
      await expect(
        page.getByRole("button", { name: "E2E Attend Kid \u2014 Checked in" }),
      ).toBeVisible();
      await expect
        .poll(async () => {
          return prisma.attendance.count({
            where: {
              studentId: kid.id,
              session: { course: { name: "E2E Attend Course" } },
            },
          });
        })
        .toBe(1);

      await deleteAttendance();
      await page.getByRole("button", { name: "Kiosk mode" }).click();
      await page.waitForURL("**kiosk=1**");
      await expect(
        page.getByRole("button", { name: "E2E Attend Kid \u2014 Checked in" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "E2E Attend Kid", exact: true }),
      ).toBeVisible();
    } finally {
      await deleteAttendance();
    }
  });

  test("clears the optimistic check-in when suspended membership redirects", async ({
    page,
  }) => {
    const token = (await readFile("e2e/.checkin-token", "utf8")).trim();
    const kid = await prisma.student.findFirst({
      where: { firstName: "E2E", lastName: "Attend Kid" },
      select: { id: true },
    });
    if (!kid) throw new Error("Missing E2E Attend Kid student");
    const deleteAttendance = () =>
      prisma.attendance.deleteMany({
        where: {
          studentId: kid.id,
          session: { course: { name: "E2E Attend Course" } },
        },
      });
    const invoiceNumber = 1_000_000_000 + (Date.now() % 1_000_000_000);
    const invoice = await prisma.invoice.create({
      data: {
        number: invoiceNumber,
        studentId: kid.id,
        status: "OPEN",
        issueDate: new Date(Date.now() - 45 * 86_400_000),
        dueDate: new Date(Date.now() - 40 * 86_400_000),
        items: {
          create: {
            description: "Overdue check-in suspension test",
            quantity: 1,
            unitPriceCents: 5000,
          },
        },
      },
      select: { id: true },
    });

    await deleteAttendance();
    try {
      await page.goto(`/checkin/${token}`);
      await page.getByRole("button", { name: "E2E Attend Kid" }).click();
      await page.waitForURL(/error=suspended/);
      await expect(page.getByText("Membership suspended")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "E2E Attend Kid \u2014 Checked in" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "E2E Attend Kid", exact: true }),
      ).toBeVisible();
      expect(
        await prisma.attendance.count({
          where: {
            studentId: kid.id,
            session: { course: { name: "E2E Attend Course" } },
          },
        }),
      ).toBe(0);
    } finally {
      await deleteAttendance();
      await prisma.invoice
        .deleteMany({ where: { id: invoice.id } })
        .catch(() => undefined);
    }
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
    await expect(page.locator("#main-content")).not.toHaveClass(/max-w-3xl/);
    await expect(
      page.getByRole("heading", { name: "Check in at E2E Dojo" }),
    ).toBeVisible();

    // Exiting restores the standard page (brand mark back)
    await page.getByRole("button", { name: "Exit kiosk" }).click();
    await page.waitForURL((url) => !url.searchParams.has("kiosk"));
    await expect(page.getByText("My Dojo", { exact: true })).toBeVisible();
    await expect(page.locator("#main-content")).toHaveClass(/max-w-3xl/);
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
