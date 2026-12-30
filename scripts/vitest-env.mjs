export const TEST_STORAGE_PATH = "./.storage/files-test";
export const TEST_PGLITE_DIR = "./.pglite-test";

export function configureIsolatedTestEnv(env) {
  env.AUTH_SECRET ??= "test-only-auth-secret-00000000000000000000";
  env.APP_ENCRYPTION_KEY ??= "test-only-encryption-key-00000000000000000000";

  // Force isolated paths regardless of what `.env` supplies: tests must never
  // touch the live local storage root or a developer's PGlite data directory.
  env.DATA_STORAGE_PATH = TEST_STORAGE_PATH;

  if (env.TEST_DATABASE_URL) {
    env.DATABASE_URL = env.TEST_DATABASE_URL;
    env.DATABASE_PROVIDER = "postgres";
    delete env.DATABASE_DIR;
  } else {
    delete env.DATABASE_URL;
    env.DATABASE_PROVIDER = "pglite";
    env.DATABASE_DIR = TEST_PGLITE_DIR;
  }

  return env;
}
