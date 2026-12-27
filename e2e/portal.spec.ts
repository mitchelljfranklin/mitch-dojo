import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";
import { generateAccessToken, hashToken } from "@/lib/tokens";

// The portal is member-facing (no staff login). The spec creates the member
// and a magic-link token directly, then walks the same flow the emailed
// link triggers.
const suffix = Date.now().toString(36);
let studentId: string;
let locationId: string;

test.describe("member portal", () => {
  test("magic link opens the read-only portal; bad tokens are rejected", async ({
    page,
  }) => {
    const location = await prisma.location.create({
      data: { name: `Portal E2E Dojo ${suffix}`, isActive: true },
    });
    locationId = location.id;
    const student = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `Portal Kid ${suffix}`,
        status: "ACTIVE",
        locations: { create: { locationId: location.id, isPrimary: true } },
      },
    });
    studentId = student.id;

    const rawToken = generateAccessToken();
    await prisma.portalToken.create({
      data: {
        studentId: student.id,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    // The emailed link: exchange the token for a cookie, land on the portal.
    await page.goto(`http://localhost:3000/portal/welcome?token=${rawToken}`);
    await page.waitForURL("**/portal");
    await expect(
      page.getByRole("heading", { name: `E2E Portal Kid ${suffix}` }),
    ).toBeVisible();
    await expect(page.getByText("Your progress")).toBeVisible();
    await expect(page.getByText("Upcoming classes")).toBeVisible();
    await expect(page.getByText("Your account")).toBeVisible();
    const portalHeader = page.getByRole("banner");
    await expect(
      portalHeader.getByRole("link", { name: "Member portal" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      portalHeader.getByRole("link", { name: "Learning portal" }),
    ).toBeVisible();
    await expect(
      portalHeader.getByRole("link", { name: "Your account" }),
    ).toHaveCount(0);
    await expect(
      portalHeader.getByRole("button", { name: "Sign out" }),
    ).toBeVisible();
    await expect(page.locator("main#main-content")).toHaveClass(/max-w-5xl/);

    // An invalid token lands on the friendly rejection page (no cookie —
    // a still-valid cookie would take precedence by design).
    await page.context().clearCookies();
    await page.goto("/portal/welcome?token=garbage");
    await page.waitForURL("**/portal?error=invalid");
    await expect(page.getByText("Portal access needed")).toBeVisible();
  });
  test("documents section shows agreements and digital signing persists", async ({
    page,
  }) => {
    const location = await prisma.location.create({
      data: { name: `Portal Docs Dojo ${suffix}`, isActive: true },
    });
    const student = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `Docs Kid ${suffix}`,
        status: "ACTIVE",
        locations: { create: { locationId: location.id, isPrimary: true } },
      },
    });
    const docStudentId = student.id;

    const rawToken = generateAccessToken();
    await prisma.portalToken.create({
      data: {
        studentId: student.id,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    await page.goto(`http://localhost:3000/portal/welcome?token=${rawToken}`);
    await page.waitForURL("**/portal");
    // The portal page is heavy — interacting pre-hydration loses the
    // form action entirely (known React 19 native-submit race).
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);

    // The seeded privacy notice appears in the action-needed list
    await expect(page.getByText("Documents & consent")).toBeVisible();
    const privacyCard = page
      .locator("#documents li")
      .filter({ hasText: "Privacy information notice" })
      .first();
    await expect(privacyCard).toBeVisible();
    await expect(privacyCard.getByText("Signature needed")).toBeVisible();

    // Open the signing sheet, confirm, sign
    await privacyCard.getByRole("button", { name: "Sign now" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("checkbox").click();
    await sheet.getByLabel("Type your name to sign").fill("Portal Guardian");
    await sheet.getByRole("button", { name: "Sign agreement" }).click();

    // Durable assertion: the signature row lands in the DB (toasts are
    // transient and can race the assertion).
    await expect
      .poll(
        async () => {
          const signature = await prisma.studentAgreement.findFirst({
            where: { studentId: docStudentId, method: "PORTAL" },
          });
          return signature?.signedByName ?? "";
        },
        { timeout: 10_000 },
      )
      .toBe("Portal Guardian");

    // The signature persisted — reloading shows it in Signed current
    await page.reload();
    const signedRow = page
      .locator("#documents li")
      .filter({ hasText: "Privacy information notice" })
      .first();
    await expect(signedRow.getByText(/Version v0 · signed/)).toBeVisible();
    await expect(signedRow.getByText("Current")).toBeVisible();

    await prisma.student
      .delete({ where: { id: docStudentId } })
      .catch(() => undefined);
    await prisma.location
      .delete({ where: { id: location.id } })
      .catch(() => undefined);
  });

  test("remembers the last-viewed child in a household portal cookie", async ({
    page,
    context,
  }) => {
    const household = await prisma.household.create({
      data: { name: `Portal Family ${suffix}` },
      select: { id: true },
    });
    const first = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `First Child ${suffix}`,
        status: "ACTIVE",
        householdId: household.id,
      },
      select: { id: true },
    });
    const second = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `Second Child ${suffix}`,
        status: "ACTIVE",
        householdId: household.id,
      },
      select: { id: true },
    });
    const rawToken = generateAccessToken();
    await prisma.portalToken.create({
      data: {
        householdId: household.id,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    try {
      await context.clearCookies();
      await page.goto(`http://localhost:3000/portal/welcome?token=${rawToken}`);
      await page.waitForURL("**/portal");
      await expect(
        page.getByRole("heading", { name: `E2E First Child ${suffix}` }),
      ).toBeVisible();

      await page
        .getByRole("link", { name: `E2E Second Child ${suffix}` })
        .click();
      await page.waitForURL(`**/portal?child=${second.id}`);
      await expect(
        page.getByRole("heading", { name: `E2E Second Child ${suffix}` }),
      ).toBeVisible();

      // Visiting the bare portal URL restores the remembered child cookie.
      await page.goto("/portal");
      await expect(
        page.getByRole("heading", { name: `E2E Second Child ${suffix}` }),
      ).toBeVisible();

      // A query child always wins over the cookie.
      await page.goto(`/portal?child=${first.id}`);
      await expect(
        page.getByRole("heading", { name: `E2E First Child ${suffix}` }),
      ).toBeVisible();
    } finally {
      await prisma.portalToken
        .deleteMany({ where: { householdId: household.id } })
        .catch(() => undefined);
      await prisma.student
        .deleteMany({ where: { householdId: household.id } })
        .catch(() => undefined);
      await prisma.household
        .delete({ where: { id: household.id } })
        .catch(() => undefined);
    }
  });
});

test.afterAll(async () => {
  if (studentId) {
    await prisma.student
      .delete({ where: { id: studentId } })
      .catch(() => undefined);
  }
  if (locationId) {
    await prisma.location
      .delete({ where: { id: locationId } })
      .catch(() => undefined);
  }
  await prisma.$disconnect();
});
