import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

const suffix = Date.now().toString(36);
const trainerName = `Roster Sensei ${suffix}`;

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("trainers roster", () => {
  test.afterAll(async () => {
    await prisma.trainer
      .deleteMany({ where: { name: { startsWith: "Roster Sensei" } } })
      .catch(() => undefined);
    await prisma.$disconnect();
  });

  test("shows readiness banner, filters, enriched cards and direct verifications action", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/trainers");

    await expect(page.getByRole("heading", { name: "Trainers" })).toBeVisible();
    await expect(
      page.getByText(
        /trainer(s)? (need|needs) verification attention|All trainer verifications are up to date/,
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Verification types" }),
    ).toHaveAttribute("href", "/admin/verifications");

    // Status and verification-state filters are URL-backed and validated.
    await page.locator("#trainer-status-filter").selectOption("inactive");
    await expect(page).toHaveURL(/status=inactive/);
    await page
      .locator("#trainer-verification-filter")
      .selectOption("attention");
    await expect(page).toHaveURL(/verification=attention/);
    await page.goto("/trainers?status=bogus&verification=bogus");
    await expect(page.getByRole("heading", { name: "Trainers" })).toBeVisible();
    await expect(page.getByText("Something went wrong")).toHaveCount(0);

    // Create a trainer with phone and bio; card shows contact + account state.
    await page.goto("/trainers");
    await page.getByRole("button", { name: "New trainer" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill(trainerName);
    await dialog.getByLabel("Phone").fill("0412 555 999");
    await dialog.getByLabel("Bio").fill("Roster bio for e2e coverage.");
    await dialog.getByRole("button", { name: "Create trainer" }).click();
    await expect(page.getByText(trainerName).first()).toBeVisible();

    await page.locator("#trainer-search").fill(trainerName);
    await expect(page).toHaveURL(/q=Roster/);
    const card = page
      .locator('[data-slot="section-card"]')
      .filter({ hasText: trainerName })
      .first();
    await expect(card.getByText("0412 555 999")).toBeVisible();
    await expect(card.getByText("Roster bio for e2e coverage.")).toBeVisible();
    await expect(card.getByText("No linked account")).toBeVisible();

    // Direct Verifications action opens the editor sheet on the trainer.
    await card
      .getByRole("button", { name: `Verifications ${trainerName}` })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("Verifications").first()).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test("editor allows save/create when accounts fail and preserves linked account", async ({
    page,
  }) => {
    const trainerName = `Editor Sensei ${suffix}`;
    const lookupFailureName = `Roster Sensei Lookup ${suffix}`;
    const type = await prisma.verificationType.create({
      data: {
        name: `E2E Credential ${suffix}`,
        required: true,
        requiresExpiry: true,
        isActive: true,
        sortOrder: 999,
      },
    });
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: E2E_ADMIN_EMAIL },
      select: { id: true },
    });
    try {
      await signIn(page);
      await page.goto("/trainers");
      await page.getByRole("button", { name: "New trainer" }).click();
      const createDialog = page.getByRole("dialog");
      await createDialog.getByLabel("Name").fill(trainerName);
      await createDialog
        .getByRole("button", { name: "Create trainer" })
        .click();
      await expect(page.getByText(trainerName).first()).toBeVisible();

      const trainer = await prisma.trainer.findFirstOrThrow({
        where: { name: trainerName },
        select: { id: true },
      });
      await prisma.trainer.update({
        where: { id: trainer.id },
        data: { userId: admin.id },
      });
      await page.goto("/trainers");

      const card = page
        .locator('[data-slot="section-card"]')
        .filter({ hasText: trainerName })
        .first();
      await expect(
        card.getByText(`Linked account: ${E2E_ADMIN_EMAIL}`),
      ).toBeVisible();

      // Error loading staff accounts: show Retry, but saving stays enabled and
      // the hidden field preserves the currently linked account.
      await page.route("**/api/trainers/linkable-users", (route) =>
        route.fulfill({ status: 500, body: "{}" }),
      );
      await card.getByRole("button", { name: `Edit ${trainerName}` }).click();
      let dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("button", { name: "Retry" })).toBeVisible();
      await expect(
        dialog.getByText("Could not load staff accounts to link."),
      ).toBeVisible();
      const saveButton = dialog.getByRole("button", {
        name: "Save",
        exact: true,
      });
      await expect(saveButton).toBeEnabled();
      await expect(
        dialog.getByText(/Audit history is preserved/).first(),
      ).toBeVisible();
      await dialog.getByLabel("Bio").fill("Saved while account lookup failed.");
      await saveButton.click();
      await expect(page.getByText("Trainer updated.").first()).toBeVisible();
      await expect(
        card.getByText("Saved while account lookup failed."),
      ).toBeVisible();
      await expect(
        card.getByText(`Linked account: ${E2E_ADMIN_EMAIL}`),
      ).toBeVisible();

      // Creating an unlinked trainer still works during a lookup outage.
      await page.getByRole("button", { name: "New trainer" }).click();
      dialog = page.getByRole("dialog");
      await dialog.getByLabel("Name").fill(lookupFailureName);
      const createButton = dialog.getByRole("button", {
        name: "Create trainer",
      });
      await expect(createButton).toBeEnabled();
      await createButton.click();
      await expect(page.getByText(lookupFailureName).first()).toBeVisible();
      await page.unroute("**/api/trainers/linkable-users");

      // Retrying while loading keeps Save enabled until options resolve.
      await page.goto("/trainers");
      const cardAgain = page
        .locator('[data-slot="section-card"]')
        .filter({ hasText: trainerName })
        .first();
      await page.route("**/api/trainers/linkable-users", (route) =>
        route.fulfill({ status: 500, body: "{}" }),
      );
      await cardAgain
        .getByRole("button", { name: `Edit ${trainerName}` })
        .click();
      dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("button", { name: "Retry" })).toBeVisible();
      await page.unroute("**/api/trainers/linkable-users");
      await page.route("**/api/trainers/linkable-users", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 400));
        await route.continue();
      });
      await dialog.getByRole("button", { name: "Retry" }).click();
      await expect(dialog.getByText("Loading staff accounts…")).toBeVisible();
      await expect(
        dialog.getByRole("button", { name: "Save", exact: true }),
      ).toBeEnabled();
      await expect(dialog.getByText("Loading staff accounts…")).toBeHidden({
        timeout: 5000,
      });
      await page.unroute("**/api/trainers/linkable-users");

      // Verification rows show Add, then Renew with relative expiry text.
      const row = dialog
        .locator("div.rounded-lg.border")
        .filter({ hasText: `E2E Credential ${suffix}` })
        .first();
      await expect(row.getByRole("button", { name: "Add" })).toBeVisible();
      await row.getByRole("button", { name: "Add" }).click();
      const recordDialog = page.getByRole("dialog").last();
      await recordDialog.getByLabel("Expires").fill("2020-01-01");
      await recordDialog.getByRole("button", { name: "Add" }).click();
      await expect(page.getByText("Verification saved.").first()).toBeVisible();
      await recordDialog.getByRole("button", { name: "Done" }).click();
      await expect(row.getByRole("button", { name: "Renew" })).toBeVisible();
      await expect(row.getByText(/expired .* ago/)).toBeVisible();
    } finally {
      await page
        .unrouteAll({ behavior: "ignoreErrors" })
        .catch(() => undefined);
      await prisma.trainerVerification
        .deleteMany({ where: { typeId: type.id } })
        .catch(() => undefined);
      await prisma.verificationType
        .delete({ where: { id: type.id } })
        .catch(() => undefined);
      await prisma.trainer
        .deleteMany({
          where: { name: { in: [trainerName, lookupFailureName] } },
        })
        .catch(() => undefined);
    }
  });
});
