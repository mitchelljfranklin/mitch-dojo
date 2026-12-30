import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";
import { generateAccessToken, hashToken } from "@/lib/tokens";

// The portal is member-facing (no staff login). The spec creates the member
// and a magic-link token directly, then walks the same flow the emailed
// link triggers.
const suffix = Date.now().toString(36);
let studentId: string;
let locationId: string;
let disciplineId: string;
let extraDisciplineId: string;

test.describe("member portal", () => {
  test.beforeEach(async ({ page }, testInfo) => {
    await page.setExtraHTTPHeaders({
      "x-e2e-client-ip": `portal-e2e-${suffix}-${testInfo.testId}-${testInfo.retry}`,
    });
  });

  test("magic link opens the member portal; bad tokens are rejected", async ({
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

    const discipline = await prisma.discipline.create({
      data: { name: `Portal E2E Karate ${suffix}` },
    });
    disciplineId = discipline.id;
    const [white] = await Promise.all([
      prisma.beltRangeEntry.create({
        data: {
          disciplineId: discipline.id,
          name: "White",
          colorHex: "#FFFFFF",
          order: 0,
          requiredTrainings: 0,
        },
      }),
      prisma.beltRangeEntry.create({
        data: {
          disciplineId: discipline.id,
          name: "Yellow",
          colorHex: "#FFFF00",
          order: 1,
          requiredTrainings: 1,
        },
      }),
    ]);
    const extraDiscipline = await prisma.discipline.create({
      data: { name: `Portal E2E Kobudo ${suffix}` },
    });
    extraDisciplineId = extraDiscipline.id;
    const black = await prisma.beltRangeEntry.create({
      data: {
        disciplineId: extraDiscipline.id,
        name: "Black",
        colorHex: "#111111",
        order: 0,
        requiredTrainings: 0,
      },
    });
    await prisma.studentDiscipline.createMany({
      data: [
        { studentId: student.id, disciplineId: discipline.id },
        { studentId: student.id, disciplineId: extraDiscipline.id },
      ],
    });
    await prisma.studentBelt.createMany({
      data: [
        {
          studentId: student.id,
          beltRangeEntryId: white.id,
          beltName: "White",
          colorHex: "#FFFFFF",
          awardedAt: new Date(),
        },
        {
          studentId: student.id,
          beltRangeEntryId: black.id,
          beltName: "Black",
          colorHex: "#111111",
          awardedAt: new Date(),
        },
      ],
    });
    const tomorrow = new Date();
    tomorrow.setUTCHours(0, 0, 0, 0);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    await prisma.gradingEvent.create({
      data: {
        disciplineId: discipline.id,
        name: `E2E Grading ${suffix}`,
        date: tomorrow,
      },
    });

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
    const progressCard = page.locator("#progress");
    await expect(progressCard).toContainText(`Portal E2E Karate ${suffix}`);
    await expect(progressCard).toContainText("White → Yellow");
    await expect(progressCard).toContainText("classes trained in total");
    await expect(progressCard).toContainText("Highest rank reached");
    await expect(progressCard).toContainText(`E2E Grading ${suffix}`);
    await expect(progressCard).not.toContainText("Eligible for");
    await expect(progressCard).not.toContainText("trainings");
    await expect(progressCard).not.toContainText("%");
    await expect(progressCard.getByRole("progressbar")).toHaveCount(0);
    await expect(
      progressCard.locator('span[aria-hidden="true"][style]'),
    ).toHaveCount(3);
    const tabNav = page.getByRole("navigation", { name: "Portal sections" });
    await expect(
      tabNav.getByRole("link", { name: /Overview/ }),
    ).toHaveAttribute("aria-current", "page");
    await expect(tabNav.getByRole("link", { name: /Classes/ })).toHaveAttribute(
      "href",
      "/portal?tab=classes",
    );
    await expect(
      tabNav.getByRole("link", { name: /Overview.*needs? attention/ }),
    ).toBeVisible();
    await expect(
      tabNav.getByRole("link", { name: /Documents.*needs? attention/ }),
    ).toBeVisible();
    await expect(page.getByText("Your account")).toBeVisible();
    await expect(page.getByText("Upcoming classes")).toHaveCount(0);

    await tabNav.getByRole("link", { name: /Classes/ }).click();
    await page.waitForURL("**/portal?tab=classes");
    await expect(page.getByText("Upcoming classes")).toBeVisible();
    await expect(tabNav.getByRole("link", { name: /Classes/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.locator("#next-class")).toBeVisible();

    await tabNav.getByRole("link", { name: /Progress/ }).click();
    await page.waitForURL("**/portal?tab=progress");
    await expect(page.locator("#progress")).toBeVisible();
    await expect(page.locator("#attendance")).toBeVisible();

    await tabNav.getByRole("link", { name: /Billing/ }).click();
    await page.waitForURL("**/portal?tab=billing");
    await expect(page.locator("#account")).toBeVisible();

    await tabNav.getByRole("link", { name: /Documents/ }).click();
    await page.waitForURL("**/portal?tab=documents");
    await expect(page.locator("#documents")).toContainText(
      "Documents & consent",
    );

    await tabNav.getByRole("link", { name: /Details/ }).click();
    await page.waitForURL("**/portal?tab=details");
    await expect(page.locator("#details")).toContainText("Your details");
    await expect(page.locator("#details")).toContainText("Your record");

    // Legacy section hashes redirect to the matching tab.
    for (const [hash, tab, selector] of [
      ["#documents", "documents", "#documents"],
      ["#account", "billing", "#account"],
      ["#details", "details", "#details"],
      ["#attendance", "progress", "#attendance"],
    ] as const) {
      await page.goto(`/portal${hash}`);
      await page.waitForURL(`**/portal?tab=${tab}`);
      await expect(page.locator(selector)).toBeVisible();
    }

    // Unknown or repeated tab values fall back to the first valid value.
    await page.goto("/portal?tab=unknown");
    await expect(
      tabNav.getByRole("link", { name: /Overview/ }),
    ).toHaveAttribute("aria-current", "page");
    await page.goto("/portal?tab=billing&tab=details");
    await expect(page.locator("#account")).toBeVisible();
    await expect(tabNav.getByRole("link", { name: /Billing/ })).toHaveAttribute(
      "aria-current",
      "page",
    );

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
    await page.goto("/portal?tab=documents");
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

  test("refreshes the signing sheet when an agreement changes mid-review", async ({
    page,
  }) => {
    const location = await prisma.location.create({
      data: { name: `Portal Change Dojo ${suffix}`, isActive: true },
    });
    const student = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `Change Kid ${suffix}`,
        status: "ACTIVE",
        locations: { create: { locationId: location.id, isPrimary: true } },
      },
      select: { id: true },
    });
    const title = `Portal Changed Agreement ${suffix}`;
    const document = await prisma.agreementDocument.create({
      data: {
        title,
        bodyMarkdown: "Original version body text.",
        version: 1,
        enabled: true,
        sortOrder: 9999,
        versions: {
          create: {
            version: 1,
            title,
            bodyMarkdown: "Original version body text.",
          },
        },
      },
      select: { id: true },
    });
    const rawToken = generateAccessToken();
    await prisma.portalToken.create({
      data: {
        studentId: student.id,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    try {
      await page.goto(`http://localhost:3000/portal/welcome?token=${rawToken}`);
      await page.waitForURL("**/portal");
      await page.goto("/portal?tab=documents");
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(300);

      const card = page
        .locator("#documents li")
        .filter({ hasText: title })
        .first();
      await expect(card).toBeVisible();
      await card.getByRole("button", { name: "Sign now" }).click();
      const sheet = page.getByRole("dialog");
      await expect(
        sheet.getByText("Original version body text."),
      ).toBeVisible();
      await expect(sheet.getByText(/Version v1/)).toBeVisible();

      await prisma.agreementDocument.update({
        where: { id: document.id },
        data: {
          bodyMarkdown: "Updated version body text.",
          version: 2,
        },
      });

      await sheet.getByRole("checkbox").click();
      await sheet.getByLabel("Type your name to sign").fill("Portal Guardian");
      await sheet.getByRole("button", { name: "Sign agreement" }).click();

      await expect(sheet.getByText("Updated version body text.")).toBeVisible();
      await expect(sheet.getByText(/Version v2/)).toBeVisible();
      const signatureAfterStaleAttempt =
        await prisma.studentAgreement.findUnique({
          where: {
            studentId_documentId: {
              studentId: student.id,
              documentId: document.id,
            },
          },
          select: { version: true },
        });
      expect(signatureAfterStaleAttempt).toBeNull();

      await sheet.getByRole("checkbox").check();
      await sheet
        .getByLabel("Type your name to sign")
        .fill("Portal Guardian Updated");
      await sheet.getByRole("button", { name: "Sign agreement" }).click();
      await expect
        .poll(async () => {
          const signature = await prisma.studentAgreement.findUnique({
            where: {
              studentId_documentId: {
                studentId: student.id,
                documentId: document.id,
              },
            },
            select: { version: true, signedByName: true },
          });
          return signature
            ? `${signature.version}|${signature.signedByName}`
            : "";
        })
        .toBe("2|Portal Guardian Updated");
    } finally {
      await prisma.agreementDocument
        .deleteMany({ where: { id: document.id } })
        .catch(() => undefined);
      await prisma.student
        .deleteMany({ where: { id: student.id } })
        .catch(() => undefined);
      await prisma.location
        .deleteMany({ where: { id: location.id } })
        .catch(() => undefined);
    }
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

      // Switching tabs keeps the explicit child, and switching child keeps the tab.
      await page
        .getByRole("navigation", { name: "Portal sections" })
        .getByRole("link", { name: /Details/ })
        .click();
      await page.waitForURL(`**/portal?tab=details&child=${second.id}`);
      await page
        .getByRole("link", { name: `E2E First Child ${suffix}` })
        .click();
      await page.waitForURL(`**/portal?tab=details&child=${first.id}`);
      await expect(
        page.getByRole("heading", { name: `E2E First Child ${suffix}` }),
      ).toBeVisible();
      await page
        .getByRole("link", { name: `E2E Second Child ${suffix}` })
        .click();
      await page.waitForURL(`**/portal?tab=details&child=${second.id}`);

      // Visiting the bare portal URL restores the remembered child cookie.
      await page.goto("/portal");
      await expect(
        page.getByRole("heading", { name: `E2E Second Child ${suffix}` }),
      ).toBeVisible();
      // Switching tabs with only the cookie selected keeps that child.
      await page
        .getByRole("navigation", { name: "Portal sections" })
        .getByRole("link", { name: /Details/ })
        .click();
      await page.waitForURL("**/portal?tab=details");
      await expect(
        page.getByRole("heading", { name: `E2E Second Child ${suffix}` }),
      ).toBeVisible();
      await expect(page.locator("#details")).toBeVisible();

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
  for (const id of [disciplineId, extraDisciplineId]) {
    if (!id) continue;
    await prisma.gradingEvent
      .deleteMany({ where: { disciplineId: id } })
      .catch(() => undefined);
    await prisma.discipline.delete({ where: { id } }).catch(() => undefined);
  }
  await prisma.$disconnect();
});
