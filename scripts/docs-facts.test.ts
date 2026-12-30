import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");

function readDoc(path: string): string {
  return readFileSync(resolve(ROOT, path), "utf8");
}

describe("documentation facts match the implementation", () => {
  it("lists every scheduled job on the scheduling page", () => {
    const scheduling = readDoc("docs/configuration/scheduling.md");
    expect(scheduling).toContain("agreement and verification emails");
    expect(scheduling).toContain("Membership hold auto-resume");
    expect(scheduling).toContain("Queued campaigns");
    expect(scheduling).toContain("learner invites");
    expect(scheduling).toContain("learner sign-in and password-reset tokens");
    expect(scheduling).toContain(
      "staff password-reset tokens older than 7 days",
    );
  });

  it("documents learner and staff token pruning in the cron reference", () => {
    const cron = readDoc("docs/advanced/cron.md");
    expect(cron).toContain(
      "Staff password-reset tokens older than 7 days (used or expired)",
    );
    expect(cron).toContain("Learner token & invite pruning");
    expect(cron).toContain("used or expired learner sign-in links");
    expect(cron).toContain("used or expired learner password-reset links");
  });

  it("keeps README scheduler triggers in sync", () => {
    const readme = readDoc("README.md");
    expect(readme).toContain("verification reminders");
    expect(readme).toContain("learner-token/invite pruning");
  });

  it("names the correct permission for editable templates", () => {
    const templates = readDoc("docs/configuration/templates.md");
    expect(templates).toContain("Requires `communications:edit`.");
    expect(templates).not.toContain("Requires `settings:manage`.");
  });

  it("does not describe built-in system emails as editable", () => {
    const memberPortal = readDoc("docs/user-guides/member-portal.md");
    expect(memberPortal).toContain("built-in system email");
    expect(memberPortal).not.toContain("edit it under Admin → Templates");
    const usersRoles = readDoc("docs/configuration/users-roles.md");
    expect(usersRoles).toContain("uses built-in copy");
    expect(usersRoles).not.toContain("template editable under [Templates]");
  });

  it("lists every storage writer in the orphan sweep description", () => {
    const cron = readDoc("docs/advanced/cron.md");
    expect(cron).toContain(
      "photos, attachments, logos, trainer-verification documents, learning images",
    );
  });

  it("documents the real learning permission boundaries", () => {
    const learning = readDoc("docs/configuration/learning.md");
    const manageRow = learning
      .split(/\r?\n/)
      .find((line) => line.startsWith("| `learning:manage`"));
    const inviteRow = learning
      .split(/\r?\n/)
      .find((line) => line.startsWith("| `learning:invite`"));
    expect(manageRow).toBeDefined();
    expect(manageRow).not.toContain("send/revoke member portal invites");
    expect(manageRow).not.toContain("students:edit");
    expect(manageRow).toContain("disable, re-enable or delete member accounts");
    expect(inviteRow).toBeDefined();
    expect(inviteRow).toContain(
      "Send, copy and revoke member portal invitations",
    );
  });

  it("lists editable system templates and every editable token accurately", () => {
    const templates = readDoc("docs/configuration/templates.md");
    expect(templates).toContain("nine configurable emails");
    expect(templates).toContain("| **Portal link** |");
    expect(templates).toContain("No (built-in)");
    expect(templates).toContain(
      "| `{{invoiceNumber}}` | Payment reminder | Invoice number |",
    );
    expect(templates).toContain(
      "`{{className}}` | Class reminder, Booking confirmation, New-booking alert",
    );
  });

  it("uses the real public routes and token scopes in the security model", () => {
    const security = readDoc("docs/advanced/security.md");
    expect(security).toContain(
      "| `/checkin/[token]` | Per-location revocable token in the URL |",
    );
    expect(security).not.toContain("/checkin/[location]");
    expect(security).toContain(
      "Hashed, expiring (30-day) student or household tokens",
    );
  });
});
