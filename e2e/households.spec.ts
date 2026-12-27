import { expect, test } from "@playwright/test";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

const suffix = Date.now().toString(36);

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("households", () => {
  test("creates a household with notes, filters it, and prefills Add child", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/students/households");

    const householdName = `E2E Family ${suffix}`;
    await page.getByRole("button", { name: "New household" }).first().click();
    const createDialog = page.getByRole("dialog");
    await createDialog.getByLabel("Household name *").fill(householdName);
    await createDialog.getByLabel("Contact name").fill("E2E Guardian");
    await createDialog
      .getByLabel("Contact email")
      .fill(`family-${suffix}@example.test`);
    await createDialog
      .getByLabel("Household notes")
      .fill("Pickup at the side gate");
    await createDialog
      .getByRole("button", { name: "Create household" })
      .click();
    await expect(page.getByText("Household created.").first()).toBeVisible();
    // The saved view stays mounted in the stable header sheet after refresh,
    // with the permitted post-save shortcuts.
    await expect(
      createDialog.getByRole("link", { name: "Add child" }),
    ).toBeVisible();
    await expect(
      createDialog.getByRole("button", { name: "Send portal link" }),
    ).toBeVisible();
    await createDialog.getByRole("button", { name: "Done" }).click();
    await expect(createDialog).toHaveCount(0);

    const card = page
      .locator("div.rounded-lg.border")
      .filter({ hasText: householdName })
      .first();
    await expect(card.getByText("Pickup at the side gate")).toBeVisible();

    // Search and portal-state filter are URL-backed and validated.
    await page.goto(
      `/students/households?q=${encodeURIComponent(householdName)}&portalState=none`,
    );
    await expect(page.getByText(householdName)).toBeVisible();
    await page.goto("/students/households?portalState=bogus");
    await expect(page.getByText(householdName)).toBeVisible();

    // Add child lands on the new-student form with the household selected.
    await page.goto(
      `/students/households?q=${encodeURIComponent(householdName)}`,
    );
    await page.getByRole("link", { name: "Add child" }).first().click();
    await page.waitForURL("**/students/new?householdId=*");
    await expect(page.getByText("Adding to a household")).toBeVisible();
    const householdSelect = page.locator("#householdId");
    await expect(householdSelect).not.toHaveValue("");

    // Edit sheet exposes the student roster and inheritance guidance.
    await page.goto(
      `/students/households?q=${encodeURIComponent(householdName)}`,
    );
    await page
      .getByRole("button", { name: "Edit", exact: true })
      .first()
      .click();
    const editDialog = page.getByRole("dialog");
    await expect(
      editDialog.getByText("Inheritance", { exact: true }),
    ).toBeVisible();
    await expect(editDialog.getByLabel("Add existing student")).toBeVisible();
    await editDialog.getByRole("button", { name: "Cancel" }).click();

    // Clean up the test household via its confirmed delete action.
    await page.goto(
      `/students/households?q=${encodeURIComponent(householdName)}`,
    );
    await page
      .getByRole("button", { name: "Delete", exact: true })
      .first()
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByText(householdName)).toHaveCount(0);
  });
});
