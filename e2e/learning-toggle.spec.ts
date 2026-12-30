import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";
import {
  getOrganizationSettings,
  updateOrganizationSettings,
} from "@/lib/settings";
import {
  createLearnerAccount,
  createLearnerInvite,
  createLearnerMagicToken,
  createLearnerResetToken,
  setLearnerPassword,
} from "@/lib/db/learners";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

const suffix = Date.now().toString(36);

test.describe("learning content toggle", () => {
  test("disabling learning content hides learning but keeps member portal account sign-in", async ({
    page,
    context,
  }) => {
    const toggleEmail = `e2e-toggle-${suffix}@example.test`;
    const togglePassword = "toggle-password-1234";
    const inviteEmail = `e2e-toggle-invite-${suffix}@example.test`;
    const invitePassword = "invite-password-1234";
    const student = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `Toggle Kid ${suffix}`,
        email: toggleEmail,
        status: "ACTIVE",
      },
    });
    const inviteStudent = await prisma.student.create({
      data: {
        firstName: "E2E",
        lastName: `Toggle Invite Kid ${suffix}`,
        email: inviteEmail,
        status: "ACTIVE",
      },
    });
    const account = await createLearnerAccount({
      email: toggleEmail,
      name: "Toggle Member",
      password: togglePassword,
    });
    await setLearnerPassword(account.id, togglePassword);
    await prisma.learnerAccountStudent.create({
      data: {
        accountId: account.id,
        studentId: student.id,
        relationship: "SELF",
      },
    });
    const originalOrganization = await getOrganizationSettings();

    try {
      // Turn learning content off from Admin -> General.
      await page.goto("/login");
      await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
      await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/dashboard");
      await page.goto("/admin/general");
      const learningToggle = page.locator("#org-learning-enabled");
      await expect(learningToggle).toHaveAttribute("aria-checked", "true");
      await learningToggle.click();
      await expect(learningToggle).toHaveAttribute("aria-checked", "false");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(
        page.getByText("Organization settings saved.").first(),
      ).toBeVisible();

      // Admin navigation hides Learning and direct routes are blocked.
      await expect(
        page.locator(
          'a[href="/admin/learning"], a[href="/admin/learning/learners"]',
        ),
      ).toHaveCount(0);
      await page.goto("/admin");
      await expect(page.locator('a[href="/admin/learning"]')).toHaveCount(0);
      await page.goto("/admin/learning");
      await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
      await page.goto("/admin/learning/learners");
      await expect(page.getByRole("heading", { name: "404" })).toBeVisible();

      // Member portal sign-in still works with the same account credentials.
      await context.clearCookies();
      await page.goto("/portal");
      const signInLink = page.getByRole("link", { name: "Sign in" });
      await expect(signInLink).toHaveAttribute("href", "/portal/sign-in");
      await page.goto("/portal/sign-in");
      await expect(
        page.getByRole("heading", { name: "Sign in to the member portal" }),
      ).toBeVisible();
      await page.locator("#portal-email").fill(toggleEmail);
      await page.locator("#portal-password").fill(togglePassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/portal");
      await expect(
        page.getByRole("heading", { name: `E2E Toggle Kid ${suffix}` }),
      ).toBeVisible();
      const learnerHeader = page.getByRole("banner");
      await expect(
        learnerHeader.getByRole("link", { name: "Learning portal" }),
      ).toHaveCount(0);
      await expect(
        learnerHeader.getByRole("link", { name: "Member portal" }),
      ).toHaveAttribute("aria-current", "page");

      // A signed-in visit with a safe next target honours it.
      await page.goto("/portal/sign-in?next=/learn/account");
      await page.waitForURL("**/learn/account");
      await expect(page.getByText(toggleEmail)).toBeVisible();

      // A login-screen return target falls back to the portal instead of
      // looping between the disabled learner login and portal sign-in.
      await page.goto("/portal/sign-in?next=/learn/login");
      await page.waitForURL("**/portal");
      await expect(
        page.getByRole("heading", { name: `E2E Toggle Kid ${suffix}` }),
      ).toBeVisible();
      await page.goto("/learn/account");
      await expect(page.getByText(toggleEmail)).toBeVisible();

      // Sign-out returns to the standalone portal sign-in.
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.waitForURL("**/portal/sign-in");
      await expect(page.locator("#portal-email")).toBeVisible();

      // Curriculum routes and the legacy learner login redirect to the portal.
      await page.goto("/learn");
      await page.waitForURL("**/portal");
      await page.goto("/learn/search");
      await page.waitForURL("**/portal");
      await page.goto("/learn/schedule");
      await page.waitForURL("**/portal");
      await page.goto("/learn/any-lesson");
      await page.waitForURL("**/portal");
      await page.goto("/learn/login?error=magic");
      await page.waitForURL("**/portal/sign-in?error=magic");
      await expect(
        page.getByText("That sign-in link is invalid or has expired."),
      ).toBeVisible();

      // Magic-link sign-in still lands in the member portal.
      await context.clearCookies();
      const magic = await createLearnerMagicToken(account.id);
      await page.goto(`/learn/auth/magic?token=${magic.rawToken}`);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.waitForURL("**/portal");
      await expect(
        page.getByRole("heading", { name: `E2E Toggle Kid ${suffix}` }),
      ).toBeVisible();

      // Password reset still works and returns to the portal sign-in.
      await context.clearCookies();
      const reset = await createLearnerResetToken(account.id);
      await page.goto(`/learn/auth/reset/${reset.rawToken}`);
      await page.locator("#reset-password").fill("reset-password-5678");
      await page.locator("#reset-confirm").fill("reset-password-5678");
      await page.getByRole("button", { name: "Reset password" }).click();
      await page.waitForURL("**/portal/sign-in?reset=1");
      await expect(page.getByText("Password updated.")).toBeVisible();

      // Invitations can still be accepted while learning content is off.
      await context.clearCookies();
      const invite = await createLearnerInvite({
        email: inviteEmail,
        name: "Toggle Invite Member",
        studentId: inviteStudent.id,
        createdById: null,
      });
      await page.goto(`/learn/invite/${invite.rawToken}`);
      await expect(
        page.getByText(`Join E2E Toggle Invite Kid ${suffix}`),
      ).toBeVisible();
      await page.getByLabel("Your name").fill("Toggle Invite Member");
      await page.getByLabel("Password", { exact: true }).fill(invitePassword);
      await page.getByLabel("Confirm password").fill(invitePassword);
      await page.getByRole("button", { name: "Join member portal" }).click();
      await page.waitForURL("**/portal");
      await expect(
        page.getByRole("heading", {
          name: `E2E Toggle Invite Kid ${suffix}`,
        }),
      ).toBeVisible();
    } finally {
      await updateOrganizationSettings(originalOrganization);
      await prisma.learnerAccount
        .deleteMany({ where: { email: { in: [toggleEmail, inviteEmail] } } })
        .catch(() => undefined);
      await prisma.learnerInvite
        .deleteMany({ where: { email: inviteEmail } })
        .catch(() => undefined);
      await prisma.student
        .deleteMany({ where: { id: { in: [student.id, inviteStudent.id] } } })
        .catch(() => undefined);
    }
  });

  test("a signed-in account with no linked students gets guidance instead of a sign-in loop", async ({
    page,
    context,
  }) => {
    const orphanEmail = `e2e-orphan-${suffix}@example.test`;
    const orphanPassword = "orphan-password-1234";
    const account = await createLearnerAccount({
      email: orphanEmail,
      name: "Orphan Member",
      password: orphanPassword,
    });
    await setLearnerPassword(account.id, orphanPassword);
    try {
      await page.goto("/portal/sign-in");
      await page
        .getByRole("button", { name: "Email me a sign-in link instead" })
        .click();
      await page.locator("#portal-magic-email").fill(orphanEmail);
      await page.getByRole("button", { name: "Send link" }).click();
      await expect(
        page.getByText(
          "If that email is registered, a sign-in link is on its way.",
        ),
      ).toBeVisible();
      await page.getByRole("button", { name: "Password", exact: true }).click();
      await page.locator("#portal-email").fill(orphanEmail);
      await page.locator("#portal-password").fill(orphanPassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/portal");
      await expect(
        page.getByRole("heading", { name: "No members yet" }),
      ).toBeVisible();
      await expect(
        page.locator("#main-content").getByRole("link", {
          name: "Your account",
        }),
      ).toBeVisible();
      await context.clearCookies();
      await page.goto("/portal/sign-in");
      await page.locator("#portal-email").fill(orphanEmail);
      await page.locator("#portal-password").fill(orphanPassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/portal");
      await page.goto("/portal/sign-in");
      await expect(
        page.getByText(`Signed in as ${orphanEmail}.`),
      ).toBeVisible();
      await expect(page.locator("#portal-email")).toHaveCount(0);
    } finally {
      await prisma.learnerAccount
        .deleteMany({ where: { email: orphanEmail } })
        .catch(() => undefined);
    }
  });
});
