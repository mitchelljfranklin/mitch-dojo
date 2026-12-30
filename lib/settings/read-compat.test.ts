import { describe, expect, it } from "vitest";

import {
  sanitizeAppearanceSettingsRecord,
  sanitizeCommunicationsSettingsRecord,
  sanitizeEmailSettingsRecord,
  sanitizeEmailTemplateRecord,
  sanitizeMembershipsSettingsRecord,
  sanitizeOrganizationSettingsRecord,
  sanitizeSsoSettingsRecord,
  sanitizeStorageSettingsRecord,
} from "./read-compat";

describe("settings read compatibility", () => {
  it("clamps legacy over-cap text while preserving valid values", () => {
    expect(
      sanitizeOrganizationSettingsRecord({
        name: "x".repeat(150),
        supportEmail: "y".repeat(300),
      }),
    ).toEqual({ name: "x".repeat(120), supportEmail: "" });

    expect(
      sanitizeEmailSettingsRecord({
        smtpHost: "h".repeat(300),
        fromName: "n".repeat(150),
      }),
    ).toEqual({ smtpHost: "h".repeat(255), fromName: "n".repeat(120) });

    expect(
      sanitizeEmailTemplateRecord({
        classReminderSubject: "s".repeat(250),
        classReminderBody: "b".repeat(20_100),
        title: "untouched",
      }),
    ).toEqual({
      classReminderSubject: "s".repeat(200),
      classReminderBody: "b".repeat(20_000),
      title: "untouched",
    });

    expect(
      sanitizeAppearanceSettingsRecord({
        logoKey: "l".repeat(600),
        logoDarkKey: "logo-dark.png",
      }),
    ).toEqual({ logoKey: "l".repeat(512), logoDarkKey: "logo-dark.png" });

    expect(
      sanitizeStorageSettingsRecord({
        s3Bucket: "b".repeat(300),
        azureContainerName: "c".repeat(300),
      }),
    ).toEqual({
      s3Bucket: "b".repeat(255),
      azureContainerName: "c".repeat(255),
    });
  });

  it("normalizes or falls back legacy membership currencies", () => {
    expect(
      sanitizeMembershipsSettingsRecord({
        currency: " eur ",
        invoiceDueDays: 7,
      }),
    ).toEqual({ currency: "EUR", invoiceDueDays: 7 });
    expect(sanitizeMembershipsSettingsRecord({ currency: "123" })).toEqual({
      currency: "USD",
    });
    expect(sanitizeMembershipsSettingsRecord({ currency: 42 })).toEqual({
      currency: "USD",
    });
    expect(sanitizeMembershipsSettingsRecord({ invoiceDueDays: 7 })).toEqual({
      invoiceDueDays: 7,
    });
  });

  it("drops over-long legacy recipients and clamps SSO text", () => {
    expect(
      sanitizeCommunicationsSettingsRecord({
        bookingStaffAlertRecipients: [
          "ok@example.test",
          "x".repeat(255) + "@example.test",
        ],
      }),
    ).toEqual({ bookingStaffAlertRecipients: ["ok@example.test"] });

    expect(
      sanitizeSsoSettingsRecord({
        oidcName: "n".repeat(150),
        oidcIssuer: "i".repeat(600),
        allowedDomain: "d".repeat(300),
      }),
    ).toEqual({
      oidcName: "n".repeat(120),
      oidcIssuer: "i".repeat(500),
      allowedDomain: "",
    });
  });
});
