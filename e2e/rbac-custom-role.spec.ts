import { expect, test } from "@playwright/test";

import { createUser } from "@/lib/db/users";
import { PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

test.describe("custom role permission boundaries", () => {
  test.afterAll(async () => {
    await prisma.$disconnect();
  });

  test("hides student contact PII, inaccessible links and unauthorized profile entry", async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const role = await prisma.role.create({
      data: {
        name: `E2E Limited ${suffix}`,
        description: "Limited role for permission boundary coverage.",
        permissions: [
          PERMISSIONS.ANALYTICS_VIEW,
          PERMISSIONS.MEMBERSHIPS_VIEW,
          PERMISSIONS.INCIDENTS_VIEW,
          PERMISSIONS.ATTENDANCE_VIEW,
          PERMISSIONS.BELTS_VIEW,
        ],
      },
    });
    const email = `e2e-limited-${suffix}@example.test`;
    const password = "limited-password-12345";
    const studentName = `PII Check ${suffix}`;
    const studentEmail = `pii-student-${suffix}@example.test`;
    const guardianEmail = `pii-guardian-${suffix}@example.test`;
    const now = new Date();
    const birthdayMonth = now.getUTCMonth();
    const student = await prisma.student.create({
      data: {
        firstName: "PII",
        lastName: `Check ${suffix}`,
        email: studentEmail,
        phone: "0412 555 123",
        guardianEmail,
        guardianPhone: "0412 555 124",
        status: "ACTIVE",
        joinedAt: new Date(Date.now() - 30 * 86_400_000),
        dateOfBirth: new Date(Date.UTC(2015, birthdayMonth, 15)),
      },
      select: { id: true },
    });
    const incident = await prisma.incident.create({
      data: {
        studentId: student.id,
        occurredAt: now,
        title: `PII Check incident ${suffix}`,
        description: "Incident linked to a student for permission checks.",
        severity: "MINOR",
        status: "OPEN",
      },
      select: { id: true },
    });
    const plan = await prisma.membershipPlan.create({
      data: {
        name: `E2E Limited Plan ${suffix}`,
        planType: "RECURRING",
        billingPeriod: "MONTHLY",
        priceCents: 5000,
        isActive: true,
      },
      select: { id: true },
    });
    await prisma.enrollment.create({
      data: {
        studentId: student.id,
        planId: plan.id,
        status: "ACTIVE",
        startDate: new Date(Date.now() - 5 * 86_400_000),
        nextInvoiceDate: new Date(Date.now() + 5 * 86_400_000),
      },
    });
    const invoiceNumber = 1_000_000_000 + (Date.now() % 1_000_000_000);
    const invoice = await prisma.invoice.create({
      data: {
        number: invoiceNumber,
        studentId: student.id,
        status: "OPEN",
        issueDate: new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
        ),
        dueDate: new Date(
          Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate() + 7,
          ),
        ),
        items: {
          create: {
            description: "Limited plan",
            quantity: 1,
            unitPriceCents: 5000,
          },
        },
      },
      select: { id: true },
    });

    try {
      await createUser({
        name: "E2E Limited",
        email,
        password,
        roleId: role.id,
      });
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/dashboard");

      await page.getByRole("button", { name: /E2E Limited/ }).click();
      await expect(page.locator('a[href="/profile"]')).toHaveCount(0);
      await page.keyboard.press("Escape");

      await page.keyboard.press("Control+k");
      await expect(
        page.getByRole("dialog", { name: "Command palette" }),
      ).toBeVisible();
      await page
        .getByRole("combobox", { name: "Search pages" })
        .fill("Profile");
      await expect(page.getByText("No results.")).toBeVisible();
      await page.keyboard.press("Escape");

      await page.goto("/analytics");
      await expect(
        page.getByRole("heading", { name: "Analytics" }),
      ).toBeVisible();
      await expect(page.getByText(studentName).first()).toBeVisible();
      await expect(page.locator('a[href^="/students"]')).toHaveCount(0);
      await expect(page.locator('a[href="/trials"]')).toHaveCount(0);
      await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
      await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);

      await page.goto("/reports?tab=celebrations");
      await expect(page.getByText(studentName).first()).toBeVisible();
      await expect(page.getByText(guardianEmail)).toHaveCount(0);
      await expect(page.locator('a[href^="/students"]')).toHaveCount(0);
      await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
      await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
      const csvResponse = await page.request.get(
        "/api/reports/celebrations?variant=birthdays",
      );
      expect(csvResponse.status()).toBe(200);
      const csv = await csvResponse.text();
      expect(csv).toContain("Student,Day,Years,Locations");
      expect(csv).toContain(studentName);
      expect(csv).not.toContain(guardianEmail);

      await page.goto("/memberships");
      await expect(
        page.getByRole("heading", { name: "Memberships", exact: true }),
      ).toBeVisible();
      await expect(page.getByText(studentName).first()).toBeVisible();
      await expect(page.locator('a[href^="/students"]')).toHaveCount(0);

      await page.goto("/memberships/invoices");
      await expect(page.getByText(studentName).first()).toBeVisible();
      await expect(page.locator('a[href^="/students"]')).toHaveCount(0);
      await page
        .locator(`a[href="/memberships/invoices/${invoice.id}"]`)
        .first()
        .click();
      await expect(page.getByText(studentName).first()).toBeVisible();
      await expect(page.getByText(studentEmail)).toHaveCount(0);
      await expect(page.locator('a[href^="/students"]')).toHaveCount(0);

      await page.goto(`/incidents/${incident.id}`);
      await expect(page.getByText(studentName).first()).toBeVisible();
      await expect(page.locator('a[href^="/students"]')).toHaveCount(0);

      await page.goto("/belts");
      await expect(page.locator('a[href="/classes"]')).toHaveCount(0);

      const session = await prisma.classSession.findFirst({
        where: { course: { name: "E2E Attend Course" } },
        select: { id: true },
      });
      expect(session).not.toBeNull();
      await page.goto(`/sessions/${session!.id}`);
      await expect(page.locator('a[href^="/classes/"]')).toHaveCount(0);
    } finally {
      await prisma.invoice
        .deleteMany({ where: { id: invoice.id } })
        .catch(() => undefined);
      await prisma.enrollment
        .deleteMany({ where: { studentId: student.id } })
        .catch(() => undefined);
      await prisma.membershipPlan
        .deleteMany({ where: { id: plan.id } })
        .catch(() => undefined);
      await prisma.incident
        .deleteMany({ where: { id: incident.id } })
        .catch(() => undefined);
      await prisma.student
        .deleteMany({ where: { id: student.id } })
        .catch(() => undefined);
      await prisma.user.deleteMany({ where: { email } }).catch(() => undefined);
      await prisma.role
        .deleteMany({ where: { id: role.id } })
        .catch(() => undefined);
    }
  });
});
