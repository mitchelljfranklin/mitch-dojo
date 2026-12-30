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
  verifyLearnerCredentials,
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

      await page.goto(
        `/admin/learning/learners?q=${encodeURIComponent(staffEmail)}`,
      );
      await expect(
        page.getByRole("link", { name: "Learners", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        page.getByRole("link", {
          name: `E2E Invite Kid ${suffix}`,
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByText(`Invite pending for ${staffEmail}`),
      ).toBeVisible();

      await page.goto(`/students/${student.id}`);
      await expect(page.getByText("Member portal accounts")).toBeVisible();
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

      await page.goto(
        `/admin/learning/learners?q=${encodeURIComponent(staffEmail)}&access=none`,
      );
      await expect(
        page
          .getByRole("link", {
            name: `E2E Invite Kid ${suffix}`,
            exact: true,
          })
          .first(),
      ).toBeVisible();
      await expect(
        page.getByText(`Invite pending for ${staffEmail}`),
      ).toHaveCount(0);

      await page.goto(`/students/${student.id}`);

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

  test("invite sheet lets staff choose the recipient and create a copyable link without SMTP", async ({
    page,
  }) => {
    const email = `e2e-invite-sheet-${suffix}@example.test`;
    const guardianEmail = `e2e-invite-sheet-guardian-${suffix}@example.test`;
    const student = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `Sheet Kid ${suffix}`,
        email,
        guardianName: "Sheet Guardian",
        guardianEmail,
        status: "ACTIVE",
      },
    });

    try {
      await page.goto("/login");
      await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
      await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/dashboard");

      await page.goto(
        `/admin/learning/learners?q=${encodeURIComponent(`Sheet Kid ${suffix}`)}&access=none`,
      );
      await page
        .getByRole("button", { name: "Invite to portal" })
        .first()
        .click();
      const sheet = page.getByRole("dialog");
      await expect(
        sheet.getByRole("heading", { name: "Invite to portal" }),
      ).toBeVisible();
      await expect(sheet.getByText("Email is not configured")).toBeVisible();
      await sheet.getByLabel("Send invite to").selectOption("student");
      await sheet.getByRole("button", { name: "Create invite link" }).click();

      await expect(
        sheet.getByText(
          `Invite created for ${email}. Copy the link below to send it.`,
        ),
      ).toBeVisible();
      const linkInput = sheet.getByLabel("Invite link");
      await expect(linkInput).toBeVisible();
      expect(await linkInput.inputValue()).toContain("/learn/invite/");

      const invite = await prisma.learnerInvite.findFirst({
        where: { email, studentId: student.id, acceptedAt: null },
        orderBy: { createdAt: "desc" },
      });
      expect(invite).not.toBeNull();

      await sheet.getByRole("button", { name: "Done" }).click();
      await expect(sheet).toHaveCount(0);
      await expect(
        page.getByRole("link", {
          name: `E2E Sheet Kid ${suffix}`,
          exact: true,
        }),
      ).toHaveCount(0);
    } finally {
      await prisma.learnerInvite
        .deleteMany({ where: { email: { contains: suffix } } })
        .catch(() => undefined);
      await prisma.student
        .delete({ where: { id: student.id } })
        .catch(() => undefined);
    }
  });

  test("passwordless learner sets a password, signs in, and changes it", async ({
    page,
  }) => {
    const learnerEmail = `e2e-first-password-${suffix}@example.test`;
    const firstPassword = "first-password-1234";
    const secondPassword = "second-password-5678";
    const account = await createLearnerAccount({
      email: learnerEmail,
      name: "SSO Learner",
    });
    const magic = await createLearnerMagicToken(account.id);

    try {
      await page.goto(`/learn/auth/magic?token=${magic.rawToken}`);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.waitForURL("**/learn");

      await page.goto("/learn/account");
      await expect(page.getByText("Sign-in link only")).toBeVisible();
      await expect(
        page.getByText(
          "No password is set yet. Set one below to sign in with email and password.",
        ),
      ).toBeVisible();
      await expect(page.getByLabel("Current password")).toHaveCount(0);

      await page.getByLabel("New password").fill(firstPassword);
      await page.getByLabel("Confirm password").fill(firstPassword);
      await page.getByRole("button", { name: "Save password" }).click();
      await page.waitForURL("**/learn/login?reset=1");
      await expect(
        page.getByText("Password updated. Sign in with your new password."),
      ).toBeVisible();

      await page.locator("#learner-email").fill(learnerEmail);
      await page.locator("#learner-password").fill(firstPassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/learn");

      await page.goto("/learn/account");
      await expect(page.getByText("Password set")).toBeVisible();
      await page.getByLabel("Current password").fill(firstPassword);
      await page.getByLabel("New password").fill(secondPassword);
      await page.getByLabel("Confirm password").fill(secondPassword);
      await page.getByRole("button", { name: "Save password" }).click();
      await page.waitForURL("**/learn/login?reset=1");
      await expect
        .poll(async () => {
          const verified = await verifyLearnerCredentials(
            learnerEmail,
            secondPassword,
          );
          return verified?.id ?? "";
        })
        .toBe(account.id);
    } finally {
      await prisma.learnerAccount
        .deleteMany({ where: { email: learnerEmail } })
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
      await page.getByRole("button", { name: "Join member portal" }).click();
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
