import { describe, expect, it } from "vitest";

import { environmentSchema, isLoopbackUrl, normalizeAppUrl } from "./env";

const VALID_ENVIRONMENT = {
  NODE_ENV: "test",
  DATABASE_PROVIDER: "postgres",
  DATABASE_URL: "postgresql://test:test@localhost:5432/test",
  AUTH_SECRET: "a".repeat(32),
  APP_ENCRYPTION_KEY: "b".repeat(32),
};

describe("normalizeAppUrl", () => {
  it("strips surrounding whitespace and trailing slashes", () => {
    expect(normalizeAppUrl("  https://dojo.example.com///  ")).toBe(
      "https://dojo.example.com",
    );
    expect(normalizeAppUrl("https://dojo.example.com/base/")).toBe(
      "https://dojo.example.com/base",
    );
    expect(normalizeAppUrl("http://localhost:3000")).toBe(
      "http://localhost:3000",
    );
  });
});

describe("environmentSchema APP_URL", () => {
  it("normalizes APP_URL and defaults it when absent", () => {
    const withUrl = environmentSchema.parse({
      ...VALID_ENVIRONMENT,
      APP_URL: "https://dojo.example.com///",
    });
    expect(withUrl.APP_URL).toBe("https://dojo.example.com");

    const withoutUrl = environmentSchema.parse(VALID_ENVIRONMENT);
    expect(withoutUrl.APP_URL).toBe("http://localhost:3000");
  });

  it("rejects a blank APP_URL", () => {
    expect(
      environmentSchema.safeParse({ ...VALID_ENVIRONMENT, APP_URL: "   " })
        .success,
    ).toBe(false);
  });
});

describe("isLoopbackUrl", () => {
  it("flags loopback hosts", () => {
    expect(isLoopbackUrl("http://localhost:3000")).toBe(true);
    expect(isLoopbackUrl("http://127.0.0.1:3000")).toBe(true);
    expect(isLoopbackUrl("http://[::1]:3000")).toBe(true);
    expect(isLoopbackUrl("http://app.localhost:3000")).toBe(true);
  });

  it("accepts public and LAN origins", () => {
    expect(isLoopbackUrl("https://dojo.example.com")).toBe(false);
    expect(isLoopbackUrl("http://192.168.1.20:3000")).toBe(false);
    expect(isLoopbackUrl("https://10.0.0.5")).toBe(false);
  });

  it("returns false for unparseable input", () => {
    expect(isLoopbackUrl("not a url")).toBe(false);
  });
});
