import { describe, expect, it } from "vitest";

import {
  appearanceSettingsSchema,
  communicationsSettingsSchema,
  emailSettingsSchema,
  emailTemplateSchema,
  membershipsSettingsSchema,
  organizationSettingsSchema,
  ssoSettingsSchema,
  storageSettingsSchema,
} from "./schema";

describe("organizationSettingsSchema", () => {
  it("defaults the school language to English", () => {
    expect(organizationSettingsSchema.parse({}).defaultLocale).toBe("en");
  });

  it("defaults learning content enabled and accepts disabled", () => {
    expect(organizationSettingsSchema.parse({}).learningEnabled).toBe(true);
    expect(
      organizationSettingsSchema.parse({ learningEnabled: false })
        .learningEnabled,
    ).toBe(false);
  });

  it("accepts a supported language", () => {
    expect(
      organizationSettingsSchema.parse({ defaultLocale: "es" }).defaultLocale,
    ).toBe("es");
  });

  it("rejects an unsupported language", () => {
    const result = organizationSettingsSchema.safeParse({
      defaultLocale: "zz",
    });
    expect(result.success).toBe(false);
  });
});

describe("membershipsSettingsSchema", () => {
  it("defaults tax settings when unset", () => {
    const settings = membershipsSettingsSchema.parse({});
    expect(settings.taxRatePercent).toBe(0);
    expect(settings.taxLabel).toBe("Tax");
  });

  it("rejects an out-of-range tax rate", () => {
    expect(() =>
      membershipsSettingsSchema.parse({ taxRatePercent: 150 }),
    ).toThrow();
  });

  it("defaults the agreement check-in gate off", () => {
    const settings = membershipsSettingsSchema.parse({});
    expect(settings.blockCheckinOnOutstandingAgreements).toBe(false);
  });

  it("normalizes valid currencies and rejects malformed codes", () => {
    expect(
      membershipsSettingsSchema.parse({ currency: " eur " }).currency,
    ).toBe("EUR");
    expect(membershipsSettingsSchema.parse({ currency: "jpy" }).currency).toBe(
      "JPY",
    );
    for (const currency of ["US1", "U$D", "123", "US", "USDT", "   "]) {
      expect(
        membershipsSettingsSchema.safeParse({ currency }).success,
        currency,
      ).toBe(false);
    }
  });
});

describe("appearanceSettingsSchema", () => {
  it("defaults the booking copy when unset", () => {
    const settings = appearanceSettingsSchema.parse({});
    expect(settings.bookingHeadline).toBe("Book a free trial class");
    expect(settings.bookingDescription).toBe(
      "Try a class — no experience needed, all ages welcome.",
    );
  });

  it("keeps provided booking copy", () => {
    const settings = appearanceSettingsSchema.parse({
      bookingHeadline: "Start your journey with us",
      bookingDescription: "Free trial, every Saturday.",
    });
    expect(settings.bookingHeadline).toBe("Start your journey with us");
    expect(settings.bookingDescription).toBe("Free trial, every Saturday.");
  });

  it("keeps over-long values for the server action to clamp", () => {
    // The schema reports the violation; the save action clamps silently so
    // the stored value always satisfies the public page.
    const result = appearanceSettingsSchema.safeParse({
      bookingHeadline: "x".repeat(200),
    });
    expect(result.success).toBe(false);
  });

  it("defaults the dark logo to absent and email variant to primary", () => {
    const settings = appearanceSettingsSchema.parse({});
    expect(settings.logoDarkKey).toBe("");
    expect(settings.emailLogoVariant).toBe("primary");
  });

  it("normalises quote-wrapped logo keys", () => {
    const settings = appearanceSettingsSchema.parse({
      logoKey: '"logo-abc.png"',
      logoDarkKey: '"logo-dark-abc.png"',
    });
    expect(settings.logoKey).toBe("logo-abc.png");
    expect(settings.logoDarkKey).toBe("logo-dark-abc.png");
  });

  it("rejects unknown email logo variants", () => {
    const result = appearanceSettingsSchema.safeParse({
      emailLogoVariant: "rainbow",
    });
    expect(result.success).toBe(false);
  });

  it("accepts the dark email variant", () => {
    const settings = appearanceSettingsSchema.parse({
      emailLogoVariant: "dark",
    });
    expect(settings.emailLogoVariant).toBe("dark");
  });

  it("validates brand hex colours strictly", () => {
    expect(
      appearanceSettingsSchema.parse({
        primaryHex: "#22c55e",
        secondaryHex: "",
      }),
    ).toMatchObject({ primaryHex: "#22c55e", secondaryHex: "" });
    expect(
      appearanceSettingsSchema.safeParse({
        primaryHex: "#123456; } body { background: red",
      }).success,
    ).toBe(false);
    expect(
      appearanceSettingsSchema.safeParse({ secondaryHex: "red" }).success,
    ).toBe(false);
  });
});

describe("communicationsSettingsSchema", () => {
  it("defaults booking confirmations to enabled", () => {
    const settings = communicationsSettingsSchema.parse({});
    expect(settings.bookingConfirmationsEnabled).toBe(true);
  });

  it("defaults staff alerts enabled with an empty recipient list", () => {
    const settings = communicationsSettingsSchema.parse({});
    expect(settings.bookingStaffAlertsEnabled).toBe(true);
    expect(settings.bookingStaffAlertRecipients).toEqual([]);
  });

  it("keeps provided staff alert recipients", () => {
    const settings = communicationsSettingsSchema.parse({
      bookingStaffAlertRecipients: [" sensei@example.com "],
    });
    expect(settings.bookingStaffAlertRecipients).toEqual([
      "sensei@example.com",
    ]);
  });

  it("rejects malformed staff alert recipients", () => {
    const result = communicationsSettingsSchema.safeParse({
      bookingStaffAlertRecipients: ["not-an-email"],
    });
    expect(result.success).toBe(false);
  });

  it("defaults agreement reminders to enabled", () => {
    const settings = communicationsSettingsSchema.parse({});
    expect(settings.agreementRemindersEnabled).toBe(true);
  });
});

describe("emailTemplateSchema", () => {
  it("defaults the booking template with the class tokens", () => {
    const settings = emailTemplateSchema.parse({});
    expect(settings.bookingSubject).toContain("{{appName}}");
    expect(settings.bookingBody).toContain("{{studentName}}");
    expect(settings.bookingBody).toContain("{{className}}");
    expect(settings.bookingBody).toContain("{{classTime}}");
  });

  it("defaults the staff alert template with the booking tokens", () => {
    const settings = emailTemplateSchema.parse({});
    expect(settings.bookingStaffSubject).toContain("{{appName}}");
    expect(settings.bookingStaffBody).toContain("{{studentName}}");
    expect(settings.bookingStaffBody).toContain("{{bookingFor}}");
    expect(settings.bookingStaffBody).toContain("{{contact}}");
    expect(settings.bookingStaffBody).toContain("{{classTime}}");
  });
});

describe("settings free-text bounds", () => {
  it("caps organization, SMTP and identity-provider strings", () => {
    expect(
      organizationSettingsSchema.safeParse({ name: "x".repeat(121) }).success,
    ).toBe(false);
    expect(
      organizationSettingsSchema.safeParse({
        supportEmail: "x".repeat(255) + "@example.com",
      }).success,
    ).toBe(false);
    expect(
      emailSettingsSchema.safeParse({ smtpHost: "x".repeat(256) }).success,
    ).toBe(false);
    expect(
      emailSettingsSchema.safeParse({ fromName: "x".repeat(121) }).success,
    ).toBe(false);
    expect(
      emailSettingsSchema.safeParse({
        smtpOAuth2RefreshToken: "x".repeat(4097),
      }).success,
    ).toBe(false);
    expect(
      ssoSettingsSchema.safeParse({ oidcIssuer: "x".repeat(501) }).success,
    ).toBe(false);
    expect(
      ssoSettingsSchema.safeParse({ allowedDomain: "x".repeat(254) }).success,
    ).toBe(false);
    expect(
      ssoSettingsSchema.safeParse({ autoProvisionRoleId: "x".repeat(65) })
        .success,
    ).toBe(false);
  });

  it("caps storage and logo keys", () => {
    expect(
      storageSettingsSchema.safeParse({ s3Bucket: "x".repeat(256) }).success,
    ).toBe(false);
    expect(
      storageSettingsSchema.safeParse({
        azureConnectionString: "x".repeat(4097),
      }).success,
    ).toBe(false);
    expect(
      appearanceSettingsSchema.safeParse({ logoKey: "x".repeat(513) }).success,
    ).toBe(false);
  });

  it("caps email template subjects, bodies and recipient addresses", () => {
    expect(
      emailTemplateSchema.safeParse({ resetSubject: "x".repeat(201) }).success,
    ).toBe(false);
    expect(
      emailTemplateSchema.safeParse({ resetBody: "x".repeat(20_001) }).success,
    ).toBe(false);
    expect(
      communicationsSettingsSchema.safeParse({
        verificationReminderRecipients: ["x".repeat(255) + "@example.com"],
      }).success,
    ).toBe(false);
  });
});
