import { describe, expect, it } from "vitest";

import { isSmtpConfigured, smtpStatus } from "./email-status";

describe("SMTP status helpers", () => {
  it("treats blank hosts as not configured", () => {
    expect(isSmtpConfigured("")).toBe(false);
    expect(isSmtpConfigured("   ")).toBe(false);
    expect(smtpStatus("")).toBe("notConfigured");
  });

  it("treats a saved host as configured", () => {
    expect(isSmtpConfigured("smtp.example.com")).toBe(true);
    expect(smtpStatus("smtp.example.com")).toBe("configured");
  });
});
