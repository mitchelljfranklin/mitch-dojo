import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";
import {
  createLearnerAccount,
  createLearnerInvite,
  createLearnerMagicToken,
  createLearnerResetToken,
  findLearnerAccountByEmail,
  setLearnerPassword,
} from "@/lib/db/learners";

const suffix = Date.now().toString(36);
const email = `e2e-learner-${suffix}@example.test`;
const password = "learner-password-1234";

test.describe("learner authentication", () => {
  test("staff see and revoke a pending invite", async ({ page }) => {
    const staffEmail = `e2e-invite-staff-${suffix}@example.test`;
    const student = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `Invite Kid ${suffix}`,
        email: staffEmail,
        status: "ACTIVE",
      },
    });
    await createLearnerInvite({
      email: staffEmail,
      name: "Invite Kid",
      studentId: student.id,
      createdById: null,
    });

    try {
      await page.goto("/login");
      await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
      await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/dashboard");

      await page.goto(`/students/${student.id}`);
      await expect(page.getByText("Learning portal")).toBeVisible();
      await expect(
        page.getByText(`Invite pending for ${staffEmail}`),
      ).toBeVisible();
      await page.getByRole("button", { name: "Revoke" }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Revoke" })
        .click();
      await expect(
        page.getByText(`Invite pending for ${staffEmail}`),
      ).toHaveCount(0);

      // An accepted account can be disabled and re-enabled from the record.
      const account = await createLearnerAccount({
        email: staffEmail,
        name: "Invite Kid",
      });
      await prisma.learnerAccountStudent.create({
        data: {
          accountId: account.id,
          studentId: student.id,
          relationship: "SELF",
        },
      });
      await page.reload();
      await page.getByRole("button", { name: "Disable access" }).click();
      await expect(page.getByText("Disabled", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Enable access" }).click();
      await expect(
        page.getByRole("button", { name: "Disable access" }),
      ).toBeVisible();
    } finally {
      await prisma.learnerAccount
        .deleteMany({ where: { email: staffEmail } })
        .catch(() => undefined);
      await prisma.learnerInvite
        .deleteMany({ where: { email: staffEmail } })
        .catch(() => undefined);
      await prisma.student
        .delete({ where: { id: student.id } })
        .catch(() => undefined);
    }
  });

  test("invite, password login, magic link, and portal access", async ({
    page,
    context,
  }) => {
    const student = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `Learning Kid ${suffix}`,
        email,
        status: "ACTIVE",
      },
    });
    const invite = await createLearnerInvite({
      email,
      name: "E2E Learner",
      studentId: student.id,
      createdById: null,
    });

    try {
      // A learner session must not authenticate the staff dashboard.
      await page.goto("/dashboard");
      await page.waitForURL("**/login**");

      // Accept the invite and set a local password.
      await page.goto(`/learn/invite/${invite.rawToken}`);
      await expect(
        page.getByText(`Join E2E Learning Kid ${suffix}`),
      ).toBeVisible();
      await page.getByLabel("Your name").fill("E2E Learner");
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByLabel("Confirm password").fill(password);
      await page.getByRole("button", { name: "Join learning portal" }).click();
      await page.waitForURL("**/learn");
      const learnerHeader = page.getByRole("banner");
      await expect(
        learnerHeader.getByRole("link", { name: "Learning portal" }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        learnerHeader.getByRole("link", { name: "Member portal" }),
      ).toBeVisible();
      await expect(
        learnerHeader.getByRole("link", { name: "Your account" }),
      ).toBeVisible();
      await expect(
        learnerHeader.getByRole("button", { name: "Sign out" }),
      ).toBeVisible();
      await page.goto("/portal");
      await expect(
        page.getByRole("heading", { name: `E2E Learning Kid ${suffix}` }),
      ).toBeVisible();
      await expect(
        learnerHeader.getByRole("link", { name: "Member portal" }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        learnerHeader.getByRole("link", { name: "Your account" }),
      ).toBeVisible();
      await expect(page.locator("main#main-content")).toHaveClass(/max-w-5xl/);

      const learnerCookies = await context.cookies();
      expect(learnerCookies.map((cookie) => cookie.name)).toContain(
        "learner_session",
      );
      await page.goto("/dashboard");
      await page.waitForURL("**/login**");

      await page.goto("/learn/account");
      await expect(page.getByText(email)).toBeVisible();
      await expect(page.getByText(`E2E Learning Kid ${suffix}`)).toBeVisible();
      await expect(
        learnerHeader.getByRole("link", { name: "Your account" }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        learnerHeader.getByRole("link", { name: "Member portal" }),
      ).toBeVisible();
      await expect(page.locator("main#main-content")).toHaveClass(/max-w-4xl/);
      await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(
        1,
      );

      // Sign out, then sign in with the password.
      await page.goto("/portal");
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.waitForURL("**/portal");
      await expect(page.getByText("Portal access needed")).toBeVisible();
      await expect(
        learnerHeader.getByRole("button", { name: "Sign out" }),
      ).toHaveCount(0);
      await expect(
        learnerHeader.getByRole("link", { name: "Your account" }),
      ).toHaveCount(0);

      await page.goto("/learn/login");
      await page.locator("#learner-email").fill(email);
      await page.locator("#learner-password").fill(password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/learn");
      await page.goto("/portal");
      await expect(
        page.getByRole("heading", { name: `E2E Learning Kid ${suffix}` }),
      ).toBeVisible();

      // Magic-link sign-in in a clean browser context.
      const account = await findLearnerAccountByEmail(email);
      expect(account).not.toBeNull();
      await setLearnerPassword(account!.id, password);
      const magic = await createLearnerMagicToken(account!.id);

      await context.clearCookies();
      await page.goto(`/learn/auth/magic?token=${magic.rawToken}`);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.waitForURL("**/learn");
      await page.goto("/portal");
      await expect(
        page.getByRole("heading", { name: `E2E Learning Kid ${suffix}` }),
      ).toBeVisible();

      // Password reset from a one-time token.
      const newPassword = "reset-password-5678";
      const reset = await createLearnerResetToken(account!.id);
      await context.clearCookies();
      await page.goto(`/learn/auth/reset/${reset.rawToken}`);
      await page.locator("#reset-password").fill(newPassword);
      await page.locator("#reset-confirm").fill(newPassword);
      await page.getByRole("button", { name: "Reset password" }).click();
      await page.waitForURL("**/learn/login?reset=1");
      await expect(page.getByText("Password updated.")).toBeVisible();

      await page.locator("#learner-email").fill(email);
      await page.locator("#learner-password").fill(newPassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/learn");

      // Disabling the account invalidates the existing session immediately.
      await prisma.learnerAccount.update({
        where: { id: account!.id },
        data: { disabled: true },
      });
      await page.goto("/portal");
      await expect(page.getByText("Portal access needed")).toBeVisible();
    } finally {
      await prisma.learnerAccount
        .deleteMany({ where: { email } })
        .catch(() => undefined);
      await prisma.learnerInvite
        .deleteMany({ where: { email } })
        .catch(() => undefined);
      await prisma.student
        .delete({ where: { id: student.id } })
        .catch(() => undefined);
    }
  });
});
