import { describe, expect, it } from "vitest";

import { isSmtpConfigured, normalizeSmtpHost } from "./email-status";

describe("SMTP status helpers", () => {
  it("treats blank and whitespace-only hosts as not configured", () => {
    expect(isSmtpConfigured("")).toBe(false);
    expect(isSmtpConfigured("   ")).toBe(false);
    expect(normalizeSmtpHost("")).toBe("");
    expect(normalizeSmtpHost("   ")).toBe("");
  });

  it("trims a saved host consistently", () => {
    expect(isSmtpConfigured(" smtp.example.com ")).toBe(true);
    expect(normalizeSmtpHost(" smtp.example.com ")).toBe("smtp.example.com");
  });
});
