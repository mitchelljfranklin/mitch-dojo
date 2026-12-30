import { describe, expect, it } from "vitest";

import {
  configureIsolatedTestEnv,
  TEST_PGLITE_DIR,
  TEST_STORAGE_PATH,
} from "./vitest-env.mjs";

describe("configureIsolatedTestEnv", () => {
  it("overrides live .env storage and PGlite paths when no test database is set", () => {
    const env: Record<string, string | undefined> = {
      DATABASE_PROVIDER: "postgres",
      DATABASE_URL: "postgresql://dev:dev@localhost:5432/mitch_dojo",
      DATABASE_DIR: "./.data/pglite",
      DATA_STORAGE_PATH: "./.storage/files",
    };

    configureIsolatedTestEnv(env);

    expect(env.DATABASE_PROVIDER).toBe("pglite");
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.DATABASE_DIR).toBe(TEST_PGLITE_DIR);
    expect(env.DATA_STORAGE_PATH).toBe(TEST_STORAGE_PATH);
  });

  it("uses the test database and still isolates storage when TEST_DATABASE_URL is set", () => {
    const env: Record<string, string | undefined> = {
      DATABASE_PROVIDER: "pglite",
      DATABASE_DIR: "./.data/pglite",
      DATA_STORAGE_PATH: "./.storage/files",
      TEST_DATABASE_URL:
        "postgresql://test:test@localhost:5432/mitch_dojo_test?schema=public",
    };

    configureIsolatedTestEnv(env);

    expect(env.DATABASE_PROVIDER).toBe("postgres");
    expect(env.DATABASE_URL).toBe(env.TEST_DATABASE_URL);
    expect(env.DATABASE_DIR).toBeUndefined();
    expect(env.DATA_STORAGE_PATH).toBe(TEST_STORAGE_PATH);
  });

  it("provides placeholder auth secrets only when unset", () => {
    const env: Record<string, string | undefined> = {};
    configureIsolatedTestEnv(env);
    expect(env.AUTH_SECRET).toBe("test-only-auth-secret-00000000000000000000");
    expect(env.APP_ENCRYPTION_KEY).toBe(
      "test-only-encryption-key-00000000000000000000",
    );

    const configured: Record<string, string | undefined> = {
      AUTH_SECRET: "custom-auth-secret-00000000000000000000",
      APP_ENCRYPTION_KEY: "custom-encryption-key-00000000000000000",
    };
    configureIsolatedTestEnv(configured);
    expect(configured.AUTH_SECRET).toBe(
      "custom-auth-secret-00000000000000000000",
    );
    expect(configured.APP_ENCRYPTION_KEY).toBe(
      "custom-encryption-key-00000000000000000",
    );
  });
});
