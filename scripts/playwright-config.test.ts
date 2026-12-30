import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const ENV_KEYS = [
  "DATABASE_URL",
  "ALLOW_TESTS_ON_THIS_DB",
  "DATA_STORAGE_PATH",
  "AUTH_SECRET",
  "APP_ENCRYPTION_KEY",
] as const;

const originalEnv = Object.fromEntries(
  ENV_KEYS.map((key) => [key, process.env[key]]),
);

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = originalEnv[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  vi.resetModules();
});

describe("playwright config", () => {
  it("forces an isolated e2e storage root even when a live path is set", async () => {
    process.env.DATABASE_URL =
      "postgresql://test:test@localhost:5432/mitch_dojo_test?schema=public";
    process.env.DATA_STORAGE_PATH = "./.storage/files";
    vi.resetModules();

    const { default: config, E2E_STORAGE_PATH } =
      await import("../playwright.config");

    const expected = path.resolve(".storage/files-e2e");
    expect(E2E_STORAGE_PATH).toBe(expected);
    expect(process.env.DATA_STORAGE_PATH).toBe(expected);
    expect(process.env.DATA_STORAGE_PATH).not.toBe(
      path.resolve(".storage/files"),
    );
    if (!config.webServer || Array.isArray(config.webServer)) {
      throw new Error("Expected a single webServer config");
    }
    expect(config.webServer.env?.DATA_STORAGE_PATH).toBe(expected);
  });
});
