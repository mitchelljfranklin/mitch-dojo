import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getEmailSettings: vi.fn(),
  getEmailSecret: vi.fn(async () => ""),
  getEmailTemplateSettings: vi.fn(),
  getAppearanceSettings: vi.fn(),
  getOrganizationSettings: vi.fn(),
  getTranslations: vi.fn(),
  create: vi.fn(async () => ({ id: "log-1" })),
  update: vi.fn(async () => ({})),
  sendMail: vi.fn(
    async (_message: {
      from?: string;
      to?: string;
      subject: string;
      html?: string;
      text?: string;
    }) => undefined,
  ),
}));

vi.mock("@/lib/settings", () => ({
  getEmailSettings: mocks.getEmailSettings,
  getEmailSecret: mocks.getEmailSecret,
  getEmailTemplateSettings: mocks.getEmailTemplateSettings,
  getAppearanceSettings: mocks.getAppearanceSettings,
  getOrganizationSettings: mocks.getOrganizationSettings,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    notificationLog: {
      create: mocks.create,
      update: mocks.update,
    },
  },
}));
vi.mock("@/lib/env", () => ({
  env: { APP_URL: "https://dojo.test" },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn(() => ({ sendMail: mocks.sendMail })),
  },
}));

const { sendEmail, sendSystemEmail, sendTestEmail } = await import("./mailer");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getEmailSettings.mockResolvedValue({
    smtpHost: "smtp.test",
    smtpPort: 587,
    smtpUser: "",
    smtpAuthType: "password",
    fromName: "Dojo",
    fromAddress: "dojo@example.test",
  });
  mocks.getEmailTemplateSettings.mockResolvedValue({
    resetSubject: "Reset {{appName}}",
    resetBody: "Reset here: {{resetUrl}}",
    portalLinkSubject: "Portal {{appName}}",
    portalLinkBody: "Portal here: {{portalUrl}}",
  });
  mocks.getAppearanceSettings.mockResolvedValue({
    emailLogoVariant: "primary",
    logoKey: null,
    logoDarkKey: null,
  });
  mocks.getOrganizationSettings.mockResolvedValue({
    name: "Northside Dojo",
    defaultLocale: "en",
  });
  mocks.getTranslations.mockImplementation(
    async () => (key: string, values?: Record<string, string>) =>
      key === "testSubject" ? `${values?.appName ?? ""} - SMTP test` : key,
  );
});

describe("email subject and body contexts", () => {
  it("renders reset and portal URLs as clickable links with query characters preserved", async () => {
    const reset = await sendEmail("member@example.test", "reset", {
      appName: "Dojo",
      resetUrl: "https://dojo.test/reset/abc?token=t_1-a&next=%2Fportal",
      expiresIn: "1 hour",
    });
    expect(reset.ok).toBe(true);
    const resetHtml = mocks.sendMail.mock.calls[0]![0].html ?? "";
    expect(resetHtml).toContain("<a href=");
    expect(resetHtml).toContain("https://dojo.test/reset/abc?token=t_1-a");
    expect(resetHtml).toContain("next=%2Fportal");

    const portal = await sendEmail("member@example.test", "portalLink", {
      appName: "Dojo",
      portalUrl: "https://dojo.test/portal/welcome?token=abc_def-123",
    });
    expect(portal.ok).toBe(true);
    const portalHtml = mocks.sendMail.mock.calls[1]![0].html ?? "";
    expect(portalHtml).toContain("<a href=");
    expect(portalHtml).toContain(
      "https://dojo.test/portal/welcome?token=abc_def-123",
    );
  });

  it("sanitizes CR/LF in system email subjects", async () => {
    const result = await sendSystemEmail(
      "member@example.test",
      "LEARNER_MAGIC_LINK",
      "Magic link\r\nBcc: evil@test",
      "Body",
    );
    expect(result.ok).toBe(true);
    expect(result.subject).toBe("Magic link Bcc: evil@test");
    expect(mocks.sendMail.mock.calls[0]![0].subject).toBe(
      "Magic link Bcc: evil@test",
    );
  });

  it("sanitizes CR/LF in test email subjects built from the organization name", async () => {
    mocks.getOrganizationSettings.mockResolvedValue({
      name: "Dojo\r\nBcc: evil@test",
      defaultLocale: "en",
    });
    const result = await sendTestEmail("staff@example.test", "staff-1");
    expect(result.ok).toBe(true);
    expect(mocks.sendMail.mock.calls[0]![0].subject).toBe(
      "Dojo Bcc: evil@test - SMTP test",
    );
  });

  it("never builds a test-email From header with an undefined address", async () => {
    mocks.getEmailSettings.mockResolvedValue({
      smtpHost: "smtp.test",
      smtpPort: 587,
      smtpUser: undefined,
      smtpAuthType: "password",
      fromName: "Dojo",
      fromAddress: "",
    });

    const result = await sendTestEmail("staff@example.test", "staff-1");

    expect(result.ok).toBe(true);
    expect(mocks.sendMail.mock.calls[0]![0].from).toBe(
      "Dojo <noreply@mitch-dojo.local>",
    );
  });

  it("uses the SMTP user as the sender when the From address is blank", async () => {
    mocks.getEmailSettings.mockResolvedValue({
      smtpHost: "smtp.test",
      smtpPort: 587,
      smtpUser: "mailbox@example.test",
      smtpAuthType: "password",
      fromName: "Dojo",
      fromAddress: "",
    });

    const result = await sendTestEmail("staff@example.test", "staff-1");

    expect(result.ok).toBe(true);
    expect(mocks.sendMail.mock.calls[0]![0].from).toBe(
      "Dojo <mailbox@example.test>",
    );
  });

  it("omits the display name when the From name is blank", async () => {
    mocks.getEmailSettings.mockResolvedValue({
      smtpHost: "smtp.test",
      smtpPort: 587,
      smtpUser: "mailbox@example.test",
      smtpAuthType: "password",
      fromName: "   ",
      fromAddress: "sender@example.test",
    });

    const result = await sendTestEmail("staff@example.test", "staff-1");

    expect(result.ok).toBe(true);
    expect(mocks.sendMail.mock.calls[0]![0].from).toBe("sender@example.test");
  });
});
