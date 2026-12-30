import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { prisma } from "@/lib/prisma";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

async function signInAsAdmin(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("shared CSV import wizard", () => {
  test("students import previews valid, duplicate and error rows, downloads template and commits", async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const email = `wizard-import-${suffix}@example.test`;

    try {
      await signInAsAdmin(page);
      await page.goto("/students/import");
      await expect(
        page.getByRole("heading", { name: "Import students" }),
      ).toBeVisible();

      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("link", { name: "Download template" }).click(),
      ]);
      expect(download.suggestedFilename()).toBe("students-template.csv");

      const csv = [
        "FirstName,LastName,Email,Status,Locations,PrimaryLocation",
        `Wizard,Import,${email},ACTIVE,E2E Dojo,E2E Dojo`,
        `Wizard,Duplicate,${email},ACTIVE,E2E Dojo,E2E Dojo`,
        `Wizard,Bad,${email}-bad,ACTIVE,Nowhere Dojo,Nowhere Dojo`,
      ].join("\n");
      const csvPath = join(tmpdir(), `students-import-${suffix}.csv`);
      await writeFile(csvPath, csv, "utf8");

      await page.getByLabel("Upload file").setInputFiles(csvPath);
      await page.getByRole("button", { name: "Check preview" }).click();
      await expect(
        page.getByRole("heading", { name: "Validation preview" }),
      ).toBeVisible();
      await expect(
        page.getByText("unknown location", { exact: false }),
      ).toBeVisible();
      await expect(
        page.getByText(/1 valid row will be imported/),
      ).toBeVisible();
      await expect(
        page.getByText(/1 error row and 1 duplicate will be skipped/),
      ).toBeVisible();
      // Row table carries localized status badges.
      await expect(page.getByText("Wizard Import").first()).toBeVisible();
      await expect(page.getByText("Wizard Duplicate").first()).toBeVisible();
      await expect(page.getByText("Wizard Bad").first()).toBeVisible();

      await page.getByRole("button", { name: "Import 1 valid row" }).click();
      await expect(
        page.getByRole("heading", { name: "Import result" }),
      ).toBeVisible();
      await expect(page.getByText("Imported 1 student.").first()).toBeVisible();
      for (const countField of ["Created", "Skipped (duplicates)", "Failed"]) {
        await expect(page.getByText(countField, { exact: true })).toBeVisible();
      }

      const created = await prisma.student.findUnique({
        where: { email },
        select: { firstName: true, lastName: true, status: true },
      });
      expect(created).toEqual({
        firstName: "Wizard",
        lastName: "Import",
        status: "ACTIVE",
      });
      const duplicate = await prisma.student.findFirst({
        where: { lastName: "Duplicate", email },
      });
      expect(duplicate).toBeNull();
    } finally {
      await prisma.student
        .deleteMany({ where: { email } })
        .catch(() => undefined);
    }
  });

  test("clears a failed commit error after Back and on a new preview", async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const email = `wizard-stale-${suffix}@example.test`;
    const planName = `Wizard Stale Plan ${suffix}`;
    const student = await prisma.student.create({
      data: {
        firstName: "Wizard",
        lastName: "StaleError",
        email,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    const plan = await prisma.membershipPlan.create({
      data: {
        name: planName,
        planType: "RECURRING",
        billingPeriod: "MONTHLY",
        priceCents: 5000,
        isActive: true,
      },
      select: { id: true },
    });

    try {
      await signInAsAdmin(page);
      await page.goto("/memberships/import");
      const csvPath = join(tmpdir(), `enrollments-stale-${suffix}.csv`);
      await writeFile(
        csvPath,
        [
          "Email,FirstName,LastName,Plan,StartDate",
          `${email},,,${planName},`,
        ].join("\n"),
        "utf8",
      );
      await page.getByLabel("Upload file").setInputFiles(csvPath);
      await page.getByRole("button", { name: "Check preview" }).click();
      await expect(
        page.getByRole("heading", { name: "Validation preview" }),
      ).toBeVisible();

      await prisma.membershipPlan.delete({ where: { id: plan.id } });
      const backButton = page.getByRole("button", { name: "Back" });
      let releaseCommit: (() => void) | undefined;
      let markCommitStarted: (() => void) | undefined;
      let delayNextCommit = true;
      const commitStarted = new Promise<void>((resolve) => {
        markCommitStarted = resolve;
      });
      await page.route("**/memberships/import*", async (route) => {
        if (route.request().method() === "POST" && delayNextCommit) {
          delayNextCommit = false;
          markCommitStarted?.();
          await new Promise<void>((resolve) => {
            releaseCommit = resolve;
          });
        }
        await route.continue();
      });
      await page.getByRole("button", { name: "Import 1 valid row" }).click();
      await commitStarted;
      await expect(backButton).toBeDisabled();
      await backButton.evaluate((button: HTMLButtonElement) => {
        button.click();
      });
      await expect(
        page.getByRole("heading", { name: "Validation preview" }),
      ).toBeVisible();
      releaseCommit?.();

      const staleError = page
        .getByRole("alert")
        .filter({ hasText: /no plan named/ });
      await expect(staleError).toBeVisible();
      await expect(backButton).toBeEnabled();

      await backButton.click();
      await expect(
        page.getByText(`enrollments-stale-${suffix}.csv`, { exact: true }),
      ).toBeVisible();
      await expect(staleError).toHaveCount(0);

      await page.getByRole("button", { name: "Check preview" }).click();
      await expect(
        page.getByRole("heading", { name: "Validation preview" }),
      ).toBeVisible();
      await expect(staleError).toHaveCount(0);
    } finally {
      await prisma.enrollment
        .deleteMany({
          where: { OR: [{ studentId: student.id }, { planId: plan.id }] },
        })
        .catch(() => undefined);
      await prisma.student
        .deleteMany({ where: { id: student.id } })
        .catch(() => undefined);
      await prisma.membershipPlan
        .deleteMany({ where: { id: plan.id } })
        .catch(() => undefined);
    }
  });

  test("enrollment import previews duplicates/errors and creates one enrollment", async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const email = `wizard-enroll-${suffix}@example.test`;
    const missingEmail = `wizard-missing-${suffix}@example.test`;
    const planName = `Wizard Plan ${suffix}`;
    const student = await prisma.student.create({
      data: {
        firstName: "Wizard",
        lastName: "Enroll",
        email,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    const plan = await prisma.membershipPlan.create({
      data: {
        name: planName,
        planType: "RECURRING",
        billingPeriod: "MONTHLY",
        priceCents: 5000,
        isActive: true,
      },
      select: { id: true },
    });

    try {
      await signInAsAdmin(page);
      await page.goto("/memberships/import");
      await expect(
        page.getByRole("heading", { name: "Import enrollments" }),
      ).toBeVisible();

      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("link", { name: "Download template" }).click(),
      ]);
      expect(download.suggestedFilename()).toBe("enrollments-template.csv");

      const csv = [
        "Email,FirstName,LastName,Plan,StartDate",
        `${email},,,${planName},`,
        `${email},,,${planName},`,
        `${missingEmail},,,${planName},`,
        `${email},,,Missing Plan ${suffix},`,
      ].join("\n");
      const csvPath = join(tmpdir(), `enrollments-import-${suffix}.csv`);
      await writeFile(csvPath, csv, "utf8");

      await page.getByLabel("Upload file").setInputFiles(csvPath);
      await page.getByRole("button", { name: "Check preview" }).click();
      await expect(
        page.getByRole("heading", { name: "Validation preview" }),
      ).toBeVisible();
      await expect(
        page.getByText(/1 valid row will be imported/),
      ).toBeVisible();
      await expect(
        page.getByText(/2 error rows and 1 duplicate will be skipped/),
      ).toBeVisible();
      await expect(
        page.getByText(new RegExp(`no plan named`)).first(),
      ).toBeVisible();
      await expect(page.getByText(/student not found/).first()).toBeVisible();

      await page.getByRole("button", { name: "Import 1 valid row" }).click();
      await expect(
        page.getByRole("heading", { name: "Import result" }),
      ).toBeVisible();
      await expect(
        page.getByText("Imported enrollments: 1 (0 already enrolled).").first(),
      ).toBeVisible();

      const enrollment = await prisma.enrollment.findFirst({
        where: { studentId: student.id, planId: plan.id },
        select: { status: true },
      });
      expect(enrollment?.status).toBe("ACTIVE");
    } finally {
      await prisma.enrollment
        .deleteMany({
          where: { OR: [{ studentId: student.id }, { planId: plan.id }] },
        })
        .catch(() => undefined);
      await prisma.student
        .deleteMany({ where: { id: student.id } })
        .catch(() => undefined);
      await prisma.membershipPlan
        .deleteMany({ where: { id: plan.id } })
        .catch(() => undefined);
    }
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
