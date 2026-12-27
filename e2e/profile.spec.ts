import { expect, test } from "@playwright/test";
import bcrypt from "bcryptjs";

import { prisma } from "@/lib/prisma";

const suffix = Date.now().toString(36);
const email = `e2e-profile-${suffix}@example.test`;
const originalPassword = "profile-password-1234";
const newPassword = "profile-password-5678";

test.describe("staff profile", () => {
  test("saves profile details independently and changes password with inline feedback", async ({
    page,
  }) => {
    const role = await prisma.role.findFirst({
      where: { name: "Viewer" },
      select: { id: true },
    });
    if (!role) throw new Error("Viewer role missing for profile e2e test.");

    const user = await prisma.user.create({
      data: {
        name: `Profile Tester ${suffix}`,
        email,
        passwordHash: await bcrypt.hash(originalPassword, 10),
        roleId: role.id,
      },
      select: { id: true },
    });

    try {
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(originalPassword);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.waitForURL("**/dashboard");

      await page.goto("/profile");
      await expect(
        page.getByRole("heading", { name: "Profile", level: 1 }),
      ).toBeVisible();
      await expect(page.getByText("Role & access")).toBeVisible();
      await expect(page.getByText("Viewer").first()).toBeVisible();
      await expect(page.getByText("Session")).toBeVisible();
      await expect(page.getByText("Signed in as")).toBeVisible();

      // Profile-only save does not require the current password.
      const updatedName = `Profile Renamed ${suffix}`;
      await page.getByLabel("Display name").fill(updatedName);
      await page.getByRole("button", { name: "Save profile" }).click();
      await expect(page.getByText("Profile updated.")).toBeVisible();
      await expect
        .poll(async () => {
          const row = await prisma.user.findUnique({
            where: { id: user.id },
            select: { name: true },
          });
          return row?.name ?? "";
        })
        .toBe(updatedName);

      // Wrong current password shows an inline error and keeps entered values.
      await page.getByLabel("Current password").fill("wrong-password");
      await page.getByLabel("New password", { exact: true }).fill(newPassword);
      await page.getByLabel("Confirm new password").fill(newPassword);
      await page.getByRole("button", { name: "Update password" }).click();
      await expect(
        page.getByText("Current password is incorrect."),
      ).toBeVisible();
      await expect(page.getByLabel("Current password")).toHaveValue(
        "wrong-password",
      );

      // Correct current password saves, clears the three fields and keeps status.
      await page.getByLabel("Current password").fill(originalPassword);
      await page.getByRole("button", { name: "Update password" }).click();
      await expect(page.getByText("Password updated.")).toBeVisible();
      await expect(page.getByLabel("Current password")).toHaveValue("");
      await expect(
        page.getByLabel("New password", { exact: true }),
      ).toHaveValue("");
      await expect(page.getByLabel("Confirm new password")).toHaveValue("");
      await expect
        .poll(async () => {
          const row = await prisma.user.findUnique({
            where: { id: user.id },
            select: { passwordHash: true },
          });
          return row
            ? await bcrypt.compare(newPassword, row.passwordHash)
            : false;
        })
        .toBe(true);
    } finally {
      await prisma.auditLog
        .deleteMany({ where: { userId: user.id } })
        .catch(() => undefined);
      await prisma.user
        .delete({ where: { id: user.id } })
        .catch(() => undefined);
    }
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
