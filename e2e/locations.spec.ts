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

async function openLocationCard(page: Page, name: string) {
  await page.goto("/admin/locations");
  await page.getByLabel("Search locations").fill(name);
  const card = page.locator("article").filter({ hasText: name });
  await expect(card).toBeVisible();
  return card;
}

async function storedToken(locationId: string): Promise<string | null> {
  const row = await prisma.location.findUnique({
    where: { id: locationId },
    select: { checkinToken: true },
  });
  return row?.checkinToken ?? null;
}

test.describe("location check-in QR", () => {
  test("generates a token explicitly, prints its QR sheet, and rotates with confirmation", async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const name = `E2E QR ${suffix}`;
    const location = await prisma.location.create({
      data: { name, isActive: true },
      select: { id: true },
    });

    try {
      await signInAsAdmin(page);
      const card = await openLocationCard(page, name);
      await expect(card.getByText("No check-in token yet")).toBeVisible();
      await expect(
        card.getByRole("button", { name: "Generate QR token" }),
      ).toBeVisible();
      await expect(card.getByRole("link", { name: "Print QR" })).toHaveCount(0);

      // Printing or loading the QR read-only never creates a token silently.
      const printPath = `/print/checkin/${location.id}`;
      await page.goto(printPath);
      await expect(
        page.getByRole("heading", { name: "No check-in token yet" }),
      ).toBeVisible();
      await expect(page.locator("img")).toHaveCount(0);
      expect(await storedToken(location.id)).toBeNull();

      // Generating the token is an explicit action.
      const cardBefore = await openLocationCard(page, name);
      await cardBefore
        .getByRole("button", { name: "Generate QR token" })
        .click();
      await expect
        .poll(async () => storedToken(location.id), { timeout: 10_000 })
        .toMatch(/^[A-Za-z0-9_-]+$/);
      const token = (await storedToken(location.id))!;

      const cardAfter = await openLocationCard(page, name);
      await expect(cardAfter.getByText("Check-in ready")).toBeVisible();
      await expect(cardAfter.getByText(`/checkin/${token}`)).toBeVisible();
      const printLink = cardAfter.getByRole("link", { name: "Print QR" });
      await expect(printLink).toHaveAttribute("href", printPath);

      // The printable sheet shows the QR and public URL; the SVG route serves it.
      await page.goto(printPath);
      await expect(
        page.getByRole("heading", { name: "Check-in QR" }),
      ).toBeVisible();
      const qrImage = page.locator(
        `img[src="/api/locations/${location.id}/checkin-qr?v=${token}"]`,
      );
      await expect(qrImage).toBeVisible();
      await expect(
        page.getByText(`http://localhost:3000/checkin/${token}`),
      ).toBeVisible();
      const qrResponse = await page.request.get(
        `/api/locations/${location.id}/checkin-qr?v=${token}`,
      );
      expect(qrResponse.status()).toBe(200);
      expect(qrResponse.headers()["content-type"]).toContain("image/svg+xml");
      expect(await qrResponse.text()).toContain("<svg");

      // Rotating requires confirmation and invalidates the old code.
      const cardRotate = await openLocationCard(page, name);
      await cardRotate.getByRole("button", { name: "Regenerate QR" }).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText("Regenerate QR").first()).toBeVisible();
      await expect(
        dialog.getByText(/invalidates any previously printed QR/i),
      ).toBeVisible();
      await dialog
        .getByRole("button", { name: "Regenerate QR", exact: true })
        .click();
      await expect
        .poll(async () => storedToken(location.id), { timeout: 10_000 })
        .not.toBe(token);
      const rotatedToken = (await storedToken(location.id))!;
      expect(rotatedToken).not.toBe(token);
      expect(rotatedToken.length).toBeGreaterThan(0);

      const cardRotated = await openLocationCard(page, name);
      await expect(
        cardRotated.getByText(`/checkin/${rotatedToken}`),
      ).toBeVisible();
      await expect(cardRotated.getByText(`/checkin/${token}`)).toHaveCount(0);

      // The old public link is rejected once the token has been rotated.
      const oldLinkResponse = await page.request.get(`/checkin/${token}`);
      expect(oldLinkResponse.status()).toBe(404);
    } finally {
      await prisma.location
        .deleteMany({ where: { id: location.id } })
        .catch(() => undefined);
    }
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
