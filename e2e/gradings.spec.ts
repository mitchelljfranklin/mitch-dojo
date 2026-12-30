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

test.describe("grading events", () => {
  test("creates an event, snapshots the eligible candidate, retries failed invites, promotes, downloads PDFs and closes", async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const disciplineName = `E2E Grading ${suffix}`;
    const studentFirstName = "Grading";
    const studentLastName = `Candidate ${suffix}`;
    const candidateName = `${studentFirstName} ${studentLastName}`;
    const studentEmail = `grading-candidate-${suffix}@example.test`;
    const eventName = `E2E Grading Day ${suffix}`;
    let eventId: string | null = null;

    const discipline = await prisma.discipline.create({
      data: {
        name: disciplineName,
        beltRangeEntries: {
          create: [
            {
              name: "White",
              colorHex: "#FFFFFF",
              order: 0,
              requiredTrainings: 0,
            },
            {
              name: "Yellow",
              colorHex: "#FACC15",
              order: 1,
              requiredTrainings: 10,
            },
          ],
        },
      },
      select: { id: true },
    });
    const student = await prisma.student.create({
      data: {
        firstName: studentFirstName,
        lastName: studentLastName,
        email: studentEmail,
        status: "ACTIVE",
        disciplines: { create: { disciplineId: discipline.id } },
      },
      select: { id: true },
    });

    try {
      await signInAsAdmin(page);
      await page.goto(`/belts/${discipline.id}?tab=gradings`);
      await expect(
        page.getByRole("heading", { name: disciplineName, level: 1 }),
      ).toBeVisible();
      await expect(page.getByText(/No gradings yet/)).toBeVisible();

      await page.getByRole("button", { name: "New grading" }).click();
      const sheet = page.getByRole("dialog");
      await expect(sheet).toBeVisible();
      await expect(sheet.getByText("Eligible candidates")).toBeVisible();
      await expect(sheet.getByText(candidateName)).toBeVisible();
      await expect(
        sheet.getByText(/1 student will be invited and snapshotted/),
      ).toBeVisible();
      await sheet.locator("#grading-name").fill(eventName);
      await sheet.locator("#grading-time").fill("10:00");
      await sheet.locator("#grading-notes").fill("E2E grading plan note");
      await sheet.getByRole("button", { name: "Create grading" }).click();
      await page.waitForURL(/\/belts\/.+\/gradings\/.+/);
      eventId = new URL(page.url()).pathname.split("/").pop() ?? null;
      expect(eventId).toBeTruthy();

      await expect(
        page.getByRole("heading", { name: eventName, level: 1 }),
      ).toBeVisible();
      await expect(page.getByText("Grading created.")).toBeVisible();
      await expect(page.getByText(candidateName)).toBeVisible();
      await expect(page.getByText("Target: White")).toBeVisible();
      await expect(
        page.getByText("E2E grading plan note").first(),
      ).toBeVisible();

      // Stale event action redirects with missing error codes still show a flash.
      const eventBaseUrl = page.url().split("?")[0]!;
      await page.goto(`${eventBaseUrl}?inviteError=missing`);
      await expect(
        page.getByText("This grading event no longer exists.").first(),
      ).toBeVisible();
      await page.goto(`${eventBaseUrl}?closeError=missing`);
      await expect(
        page.getByText("This grading event no longer exists.").first(),
      ).toBeVisible();
      await page.goto(eventBaseUrl);
      await expect(
        page.getByRole("heading", { name: eventName, level: 1 }),
      ).toBeVisible();

      // Candidate-list PDF is a real server-rendered PDF download.
      const candidateListHref = await page
        .locator('a[href*="/api/gradings/"][href*="/candidate-list"]')
        .getAttribute("href");
      expect(candidateListHref).toBeTruthy();
      const candidatePdf = await page.request.get(candidateListHref ?? "");
      expect(candidatePdf.status()).toBe(200);
      expect(candidatePdf.headers()["content-type"]).toBe("application/pdf");
      expect(
        Buffer.from(await candidatePdf.body())
          .subarray(0, 4)
          .toString("latin1"),
      ).toBe("%PDF");
      await expect(page.locator('a[href*="/certificates"]')).toHaveCount(0);

      // Closing with a pending candidate is refused with an inline message.
      await page.getByRole("button", { name: "Close grading" }).click();
      const closeDialog = page.getByRole("alertdialog");
      await expect(closeDialog).toBeVisible();
      await closeDialog.getByRole("button", { name: "Close grading" }).click();
      await page.waitForURL(/closeError=pending/);
      await expect(
        page.getByText(
          "1 candidate is still pending. Promote or mark them absent before closing.",
        ),
      ).toBeVisible();

      // Invitations without SMTP record a failed invite that can be retried.
      await page.getByRole("button", { name: "Email invitations" }).click();
      await expect
        .poll(
          async () =>
            prisma.notificationLog.count({
              where: {
                assessmentId: `grading-invite:${eventId}:${student.id}`,
              },
            }),
          { timeout: 10_000 },
        )
        .toBe(1);
      await page.reload();
      await expect(page.getByText("Invite failed")).toBeVisible();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      const retryButton = page.getByRole("button", {
        name: `Retry invitation for ${candidateName}`,
      });
      await expect(retryButton).toBeVisible();
      await retryButton.click();
      await expect(
        page.getByText("Could not re-send the invitation."),
      ).toBeVisible();

      // Promote the candidate; certificates become available.
      await page.getByRole("button", { name: "Promote", exact: true }).click();
      await expect
        .poll(
          async () =>
            (
              await prisma.gradingEventStudent.findUnique({
                where: {
                  eventId_studentId: {
                    eventId: eventId!,
                    studentId: student.id,
                  },
                },
                select: { outcome: true },
              })
            )?.outcome,
          { timeout: 10_000 },
        )
        .toBe("PROMOTED");
      await page.reload();
      await expect(
        page.getByText("Promoted", { exact: true }).first(),
      ).toBeVisible();
      const certificateHref = await page
        .locator('a[href*="/api/gradings/"][href*="/certificates"]')
        .getAttribute("href");
      expect(certificateHref).toBeTruthy();
      const certificatesPdf = await page.request.get(certificateHref ?? "");
      expect(certificatesPdf.status()).toBe(200);
      expect(certificatesPdf.headers()["content-type"]).toBe("application/pdf");
      expect(
        Buffer.from(await certificatesPdf.body())
          .subarray(0, 4)
          .toString("latin1"),
      ).toBe("%PDF");

      // With no pending candidates the event closes.
      await page.getByRole("button", { name: "Close grading" }).click();
      const finalCloseDialog = page.getByRole("alertdialog");
      await expect(finalCloseDialog).toBeVisible();
      await finalCloseDialog
        .getByRole("button", { name: "Close grading" })
        .click();
      await expect
        .poll(
          async () =>
            (
              await prisma.gradingEvent.findUnique({
                where: { id: eventId! },
                select: { status: true },
              })
            )?.status,
          { timeout: 10_000 },
        )
        .toBe("CLOSED");
      await page.reload();
      await expect(
        page.getByText("Closed", { exact: true }).first(),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Close grading" }),
      ).toHaveCount(0);
    } finally {
      const events = await prisma.gradingEvent
        .findMany({
          where: eventId ? { id: eventId } : { disciplineId: discipline.id },
          select: { id: true },
        })
        .catch(() => []);
      const eventIds = events.map((event) => event.id);
      if (eventIds.length > 0) {
        await prisma.notificationLog
          .deleteMany({
            where: {
              OR: eventIds.map((id) => ({
                assessmentId: { startsWith: `grading-invite:${id}:` },
              })),
            },
          })
          .catch(() => undefined);
      }
      await prisma.student
        .deleteMany({ where: { id: student.id } })
        .catch(() => undefined);
      await prisma.discipline
        .deleteMany({ where: { id: discipline.id } })
        .catch(() => undefined);
    }
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
