import { z } from "zod";

const databaseProviderSchema = z
  .enum(["postgres", "pglite"])
  .default("postgres");

export function normalizeAppUrl(appUrl: string): string {
  return appUrl.trim().replace(/\/+$/, "");
}

export const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DATABASE_PROVIDER: databaseProviderSchema.optional(),
    DATABASE_URL: z.string().optional(),
    DATABASE_DIR: z.string().optional(),
    AUTH_SECRET: z
      .string()
      .min(32, "AUTH_SECRET must be at least 32 characters"),
    APP_ENCRYPTION_KEY: z
      .string()
      .min(32, "APP_ENCRYPTION_KEY must be at least 32 characters"),
    APP_URL: z
      .string()
      .transform(normalizeAppUrl)
      .refine((value) => value.length > 0, "APP_URL must not be blank")
      .default("http://localhost:3000"),
    CRON_SECRET: z.string().min(1).optional(),
    DATA_STORAGE_PATH: z.string().min(1).default("./.storage/files"),
    TRUSTED_PROXY_COUNT: z.coerce.number().int().min(0).default(0),
    CLIENT_IP_HEADER: z.string().min(1).optional(),
  })
  .superRefine((values, context) => {
    const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
    const isProduction = values.NODE_ENV === "production" && !isBuildPhase;
    if (isProduction && !values.CRON_SECRET) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CRON_SECRET"],
        message: "CRON_SECRET is required in production",
      });
    }
    // A short cron secret is brute-forceable online despite timing-safe
    // comparison, so enforce real entropy where the endpoint is exposed.
    if (
      isProduction &&
      values.CRON_SECRET !== undefined &&
      values.CRON_SECRET.length < 32
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CRON_SECRET"],
        message: "CRON_SECRET must be at least 32 characters in production",
      });
    }

    const provider = databaseProviderSchema.parse(values.DATABASE_PROVIDER);
    if (provider === "postgres" && !values.DATABASE_URL) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["DATABASE_URL"],
        message: "DATABASE_URL is required when DATABASE_PROVIDER=postgres",
      });
    }
    if (provider === "pglite" && !values.DATABASE_DIR) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["DATABASE_DIR"],
        message:
          "DATABASE_DIR is required when DATABASE_PROVIDER=pglite (path to the embedded data directory)",
      });
    }
  });

export type Environment = z.infer<typeof environmentSchema>;
export type DatabaseProvider = "postgres" | "pglite";

export function deriveAuthUrl(
  existingAuthUrl: string | undefined,
  appUrl: string,
): string {
  const trimmed = existingAuthUrl?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : appUrl;
}

export function resolveDatabaseProvider(
  rawProvider: string | undefined,
): DatabaseProvider {
  return databaseProviderSchema.parse(rawProvider);
}

// True when APP_URL points at a loopback host. Emails embed absolute URLs
// built from APP_URL (logo, portal links) — a loopback APP_URL renders
// broken images and dead links for every recipient whose mail client is
// not the server itself.
export function isLoopbackUrl(appUrl: string): boolean {
  try {
    const url = new URL(appUrl);
    return (
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]" ||
      url.hostname === "::1" ||
      url.hostname.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}

function loadEnvironment(): Environment {
  const parsed = environmentSchema.safeParse(process.env);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map(
        (issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`,
      )
      .join("\n");
    throw new Error(`Invalid environment variables:\n${issues}`);
  }

  // Auth.js (NextAuth) builds callback URLs from AUTH_URL, not APP_URL.
  // Default it to APP_URL so a single public-URL setting drives both app links
  // and future SSO redirect URIs; an explicit AUTH_URL still takes precedence.
  process.env.AUTH_URL = deriveAuthUrl(
    process.env.AUTH_URL,
    parsed.data.APP_URL,
  );

  // The whole app keys "today" off the server's local calendar day
  // (check-in, reminders, analytics, session generation). A container with
  // no TZ runs in UTC, which silently shifts the day for most dojos — warn
  // loudly rather than let it surprise someone at the front desk.
  if (!process.env.TZ) {
    console.warn(
      "[env] TZ is not set — the server will use UTC for calendar days. Set TZ to your dojo's IANA zone (e.g. Australia/Brisbane) in the container/compose environment.",
    );
  }

  return parsed.data;
}

export const env = loadEnvironment();
