import { type Prisma } from "../../prisma/generated/prisma/client";
import { cache } from "react";

import { DEFAULT_AUDIT_RETENTION_DAYS } from "@/lib/audit-retention";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";

import {
  type OperationsSettings,
  type EmailSettings,
  type EmailTemplateSettings,
  type FileSettings,
  type OrganizationSettings,
  type AppearanceSettings,
  type StorageSettings,
  type CronSettings,
  type MembershipsSettings,
  type CommunicationsSettings,
  type SsoSettings,
  operationsSettingsSchema,
  emailSettingsSchema,
  emailTemplateSchema,
  fileSettingsSchema,
  organizationSettingsSchema,
  appearanceSettingsSchema,
  storageSettingsSchema,
  cronSettingsSchema,
  membershipsSettingsSchema,
  communicationsSettingsSchema,
  ssoSettingsSchema,
  SSO_CLIENT_SECRET_MAX_LENGTH,
} from "./schema";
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

function makeKey(category: string, field: string): string {
  return `${category}.${field}`;
}

const NO_SECRETS = new Set<string>();

async function readCategoryRecord(
  category: string,
): Promise<Record<string, unknown>> {
  const rows = await prisma.appSetting.findMany({ where: { category } });
  const record: Record<string, unknown> = {};
  const prefix = `${category}.`;

  for (const row of rows) {
    const field = row.key.startsWith(prefix)
      ? row.key.slice(prefix.length)
      : row.key;
    record[field] = row.value;
  }

  return record;
}

async function persistCategory(
  category: string,
  values: Record<string, unknown>,
  secretFields: ReadonlySet<string>,
): Promise<void> {
  const operations = Object.entries(values).flatMap(([field, rawValue]) => {
    const isSecret = secretFields.has(field);

    if (isSecret && (typeof rawValue !== "string" || rawValue.length === 0)) {
      return [];
    }

    const storedValue = (
      isSecret ? encryptSecret(rawValue as string) : rawValue
    ) as Prisma.InputJsonValue;
    const key = makeKey(category, field);

    return [
      prisma.appSetting.upsert({
        where: { key },
        update: { value: storedValue, category, isSecret },
        create: { key, category, value: storedValue, isSecret },
      }),
    ];
  });

  if (operations.length > 0) {
    await prisma.$transaction(operations);
  }
}

export const getOrganizationSettings = cache(
  async (): Promise<OrganizationSettings> => {
    const record = await readCategoryRecord("organization");
    return organizationSettingsSchema.parse(
      sanitizeOrganizationSettingsRecord(record),
    );
  },
);

export async function updateOrganizationSettings(
  input: OrganizationSettings,
): Promise<void> {
  await persistCategory("organization", input, NO_SECRETS);
}

export async function isLearningEnabled(): Promise<boolean> {
  return (await getOrganizationSettings()).learningEnabled;
}

const EMAIL_SECRET_FIELDS: ReadonlySet<string> = new Set([
  "smtpPassword",
  "smtpOAuth2ClientSecret",
  "smtpOAuth2RefreshToken",
]);

export type EmailSettingsView = Omit<
  EmailSettings,
  "smtpPassword" | "smtpOAuth2ClientSecret" | "smtpOAuth2RefreshToken"
> & {
  smtpPasswordConfigured: boolean;
  smtpOAuth2ClientSecretConfigured: boolean;
  smtpOAuth2RefreshTokenConfigured: boolean;
};

export async function getEmailSettings(): Promise<EmailSettingsView> {
  const record = await readCategoryRecord("email");
  const smtpPasswordConfigured =
    typeof record.smtpPassword === "string" && record.smtpPassword.length > 0;
  const smtpOAuth2ClientSecretConfigured =
    typeof record.smtpOAuth2ClientSecret === "string" &&
    record.smtpOAuth2ClientSecret.length > 0;
  const smtpOAuth2RefreshTokenConfigured =
    typeof record.smtpOAuth2RefreshToken === "string" &&
    record.smtpOAuth2RefreshToken.length > 0;
  const parsed = emailSettingsSchema.parse(
    sanitizeEmailSettingsRecord({
      ...record,
      smtpPassword: "",
      smtpOAuth2ClientSecret: "",
      smtpOAuth2RefreshToken: "",
    }),
  );

  return {
    smtpHost: parsed.smtpHost,
    smtpPort: parsed.smtpPort,
    smtpUser: parsed.smtpUser,
    fromAddress: parsed.fromAddress,
    fromName: parsed.fromName,
    smtpAuthType: parsed.smtpAuthType,
    smtpOAuth2Provider: parsed.smtpOAuth2Provider,
    smtpOAuth2ClientId: parsed.smtpOAuth2ClientId,
    smtpOAuth2Tenant: parsed.smtpOAuth2Tenant,
    smtpPasswordConfigured,
    smtpOAuth2ClientSecretConfigured,
    smtpOAuth2RefreshTokenConfigured,
  };
}

// Accepts a partial update: stored values are merged over so callers can
// change only the fields their form owns without resetting the rest. Empty
// secret fields keep the stored secret (persistCategory skips them).
export async function updateEmailSettings(
  input: Partial<EmailSettings>,
): Promise<void> {
  const record = await readCategoryRecord("email");
  // Parse with secrets blanked so merged secret values are empty when the
  // caller omits them — otherwise the stored (already-encrypted) blob would
  // be re-encrypted on every partial save.
  const merged = emailSettingsSchema.parse(
    sanitizeEmailSettingsRecord({
      ...record,
      smtpPassword: "",
      smtpOAuth2ClientSecret: "",
      smtpOAuth2RefreshToken: "",
    }),
  );
  const next = emailSettingsSchema.parse({ ...merged, ...input });
  await persistCategory(
    "email",
    next as unknown as Record<string, unknown>,
    EMAIL_SECRET_FIELDS,
  );
}

export async function getFileSettings(): Promise<FileSettings> {
  const record = await readCategoryRecord("files");
  return fileSettingsSchema.parse(record);
}

export async function updateFileSettings(input: FileSettings): Promise<void> {
  await persistCategory(
    "files",
    input as unknown as Record<string, unknown>,
    NO_SECRETS,
  );
}

export type StorageTestResult = {
  ok: boolean;
  testedAt: string;
  provider: "local" | "s3" | "azure";
};

const STORAGE_LAST_TEST_KEY = "storage.lastTest";

export async function getStorageTestResult(): Promise<StorageTestResult | null> {
  const row = await prisma.appSetting.findUnique({
    where: { key: STORAGE_LAST_TEST_KEY },
  });
  if (!row || typeof row.value !== "object" || row.value === null) {
    return null;
  }
  const value = row.value as Partial<StorageTestResult>;
  if (
    typeof value.ok !== "boolean" ||
    typeof value.testedAt !== "string" ||
    (value.provider !== "local" &&
      value.provider !== "s3" &&
      value.provider !== "azure")
  ) {
    return null;
  }
  return {
    ok: value.ok,
    testedAt: value.testedAt,
    provider: value.provider,
  };
}

export async function saveStorageTestResult(
  result: StorageTestResult,
): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key: STORAGE_LAST_TEST_KEY },
    update: { value: result, category: "storage" },
    create: {
      key: STORAGE_LAST_TEST_KEY,
      category: "storage",
      value: result,
    },
  });
}

// A stored secret that can't be decrypted (almost always because
// APP_ENCRYPTION_KEY changed) must degrade gracefully — email stops working
// and it's logged — rather than throw and 500 every page that reads a secret.
function safeDecryptSecret(value: string, settingKey: string): string | null {
  try {
    return decryptSecret(value);
  } catch (error) {
    console.error(
      `[settings] failed to decrypt "${settingKey}" — has APP_ENCRYPTION_KEY changed? Re-save this secret to fix.`,
      error instanceof Error ? error.message : String(error),
    );
    return null;
  }
}

// Decrypts an email-category secret field (smtpPassword, SMTP OAuth2
// secrets, …). Returns null when unset or undecryptable.
export async function getEmailSecret(
  field: string = "smtpPassword",
): Promise<string | null> {
  const key = `email.${field}`;
  const row = await prisma.appSetting.findUnique({ where: { key } });
  if (!row || typeof row.value !== "string" || row.value.length === 0) {
    return null;
  }
  return safeDecryptSecret(row.value, key);
}

export async function getOperationsSettings(): Promise<OperationsSettings> {
  const record = await readCategoryRecord("operations");
  return operationsSettingsSchema.parse(record);
}

// Accepts a partial update: stored values are merged over so callers can
// change only the fields their form owns without resetting the rest.
export async function updateOperationsSettings(
  input: Partial<OperationsSettings>,
): Promise<void> {
  const record = await readCategoryRecord("operations");
  const merged = operationsSettingsSchema.parse(record);
  await persistCategory(
    "operations",
    { ...merged, ...input } as unknown as Record<string, unknown>,
    NO_SECRETS,
  );
}

const EMAIL_TEMPLATE_CATEGORY = "email.template";

export async function getEmailTemplateSettings(): Promise<EmailTemplateSettings> {
  const record = await readCategoryRecord(EMAIL_TEMPLATE_CATEGORY);
  return emailTemplateSchema.parse(sanitizeEmailTemplateRecord(record));
}

export async function updateEmailTemplateFields(
  fields: Partial<Record<keyof EmailTemplateSettings, string>>,
): Promise<void> {
  await persistCategory(
    EMAIL_TEMPLATE_CATEGORY,
    fields as Record<string, unknown>,
    NO_SECRETS,
  );
}

export const getAppearanceSettings = cache(
  async (): Promise<AppearanceSettings> => {
    const record = await readCategoryRecord("appearance");
    return appearanceSettingsSchema.parse(
      sanitizeAppearanceSettingsRecord(record),
    );
  },
);

export async function updateAppearanceSettings(
  input: AppearanceSettings,
): Promise<void> {
  await persistCategory(
    "appearance",
    input as unknown as Record<string, unknown>,
    NO_SECRETS,
  );
}

const STORAGE_SECRET_FIELDS: ReadonlySet<string> = new Set([
  "s3SecretAccessKey",
  "azureConnectionString",
]);

function parseStorageSettingsRecord(
  record: Record<string, unknown>,
): StorageSettings {
  return storageSettingsSchema.parse(
    sanitizeStorageSettingsRecord({
      ...record,
      s3SecretAccessKey: "",
      azureConnectionString: "",
    }),
  );
}

export const getStorageSettings = cache(async (): Promise<StorageSettings> => {
  const record = await readCategoryRecord("storage");
  const parsed = parseStorageSettingsRecord(record);

  if (
    typeof record.s3SecretAccessKey === "string" &&
    record.s3SecretAccessKey
  ) {
    parsed.s3SecretAccessKey =
      safeDecryptSecret(record.s3SecretAccessKey, "s3SecretAccessKey") ?? "";
  }
  if (
    typeof record.azureConnectionString === "string" &&
    record.azureConnectionString
  ) {
    parsed.azureConnectionString =
      safeDecryptSecret(
        record.azureConnectionString,
        "azureConnectionString",
      ) ?? "";
  }

  return parsed;
});

export type StorageSettingsView = Omit<
  StorageSettings,
  "s3SecretAccessKey" | "azureConnectionString"
> & {
  s3SecretConfigured: boolean;
  azureConnectionStringConfigured: boolean;
};

// Safe-for-client view of storage settings mirroring getEmailSettings():
// decrypted secrets never leave the server; only presence booleans do.
// The full secrets are re-read inside lib/storage when connections are made.
export async function getStorageSettingsView(): Promise<StorageSettingsView> {
  const record = await readCategoryRecord("storage");
  const parsed = parseStorageSettingsRecord(record);
  const resolveSecretPresence = (
    field: string,
  ): { stored: string; configured: boolean } => {
    const raw = record[field];
    const stored =
      typeof raw === "string" && raw.length > 0
        ? (safeDecryptSecret(raw, field) ?? "")
        : "";
    return { stored, configured: stored.length > 0 };
  };
  const s3 = resolveSecretPresence("s3SecretAccessKey");
  const azure = resolveSecretPresence("azureConnectionString");

  return {
    provider: parsed.provider,
    s3Bucket: parsed.s3Bucket,
    s3Region: parsed.s3Region,
    s3AccessKeyId: parsed.s3AccessKeyId,
    azureContainerName: parsed.azureContainerName,
    s3SecretConfigured: s3.configured,
    azureConnectionStringConfigured: azure.configured,
  };
}

export async function updateStorageSettings(
  input: StorageSettings,
): Promise<void> {
  const parsed = storageSettingsSchema.parse(input);
  await persistCategory(
    "storage",
    parsed as unknown as Record<string, unknown>,
    STORAGE_SECRET_FIELDS,
  );
}

// Not cache(): the scheduler tick must re-read the toggle each run so
// disabling it in Settings takes effect without a restart. The "cron"
// category also holds cron.lastRun; zod strips that unknown key.
export async function getCronSettings(): Promise<CronSettings> {
  const record = await readCategoryRecord("cron");
  return cronSettingsSchema.parse(record);
}

export async function updateCronSettings(input: CronSettings): Promise<void> {
  await persistCategory("cron", input, NO_SECRETS);
}

// Not cache(): the scheduler's invoice-generation job must re-read the
// toggle each run so disabling it takes effect without a restart.
export async function getMembershipsSettings(): Promise<MembershipsSettings> {
  const record = await readCategoryRecord("memberships");
  return membershipsSettingsSchema.parse(
    sanitizeMembershipsSettingsRecord(record),
  );
}

export async function updateMembershipsSettings(
  input: Partial<MembershipsSettings>,
): Promise<void> {
  const record = await readCategoryRecord("memberships");
  const merged = membershipsSettingsSchema.parse(
    sanitizeMembershipsSettingsRecord(record),
  );
  await persistCategory(
    "memberships",
    { ...merged, ...input } as unknown as Record<string, unknown>,
    NO_SECRETS,
  );
}

// Not cache(): the scheduler's reminder jobs must re-read the toggles and
// windows each run so changes take effect without a restart.
export async function getCommunicationsSettings(): Promise<CommunicationsSettings> {
  const record = await readCategoryRecord("communications");
  return communicationsSettingsSchema.parse(
    sanitizeCommunicationsSettingsRecord(record),
  );
}

export async function updateCommunicationsSettings(
  input: Partial<CommunicationsSettings>,
): Promise<void> {
  const record = await readCategoryRecord("communications");
  const merged = communicationsSettingsSchema.parse(
    sanitizeCommunicationsSettingsRecord(record),
  );
  const next = communicationsSettingsSchema.parse({ ...merged, ...input });
  await persistCategory(
    "communications",
    next as unknown as Record<string, unknown>,
    NO_SECRETS,
  );
}

export async function getAuditRetention(): Promise<number> {
  const row = await prisma.appSetting.findUnique({
    where: { key: "audit.retentionDays" },
  });
  return (
    row && typeof row.value === "number"
      ? row.value
      : DEFAULT_AUDIT_RETENTION_DAYS
  ) as number;
}

export async function updateAuditRetention(days: number): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key: "audit.retentionDays" },
    update: { value: days },
    create: { key: "audit.retentionDays", category: "audit", value: days },
  });
}

export async function getEmailLogRetention(): Promise<number> {
  const row = await prisma.appSetting.findUnique({
    where: { key: "operations.emailLogRetentionDays" },
  });
  return (row && typeof row.value === "number" ? row.value : 14) as number;
}

export async function updateEmailLogRetention(days: number): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key: "operations.emailLogRetentionDays" },
    update: { value: days },
    create: {
      key: "operations.emailLogRetentionDays",
      category: "operations",
      value: days,
    },
  });
}

const SSO_SECRET_FIELDS: ReadonlySet<string> = new Set([
  "entraIdClientSecret",
  "googleClientSecret",
  "oidcClientSecret",
]);

const SSO_SECRET_KEYS: Record<string, string> = {
  entraId: "sso.entraIdClientSecret",
  google: "sso.googleClientSecret",
  oidc: "sso.oidcClientSecret",
};

export type SsoSettingsView = SsoSettings & {
  entraIdSecretConfigured: boolean;
  googleSecretConfigured: boolean;
  oidcSecretConfigured: boolean;
};

export type SsoSettingsWithSecrets = {
  settings: SsoSettingsView;
  secrets: Record<"entraId" | "google" | "oidc", string | null>;
};

// Reads the SSO category once and decrypts each stored client secret once.
// Used by both the safe settings view and provider construction so auth
// requests do not query/decrypt the same secrets twice.
export async function getSsoSettingsWithSecrets(): Promise<SsoSettingsWithSecrets> {
  const record = await readCategoryRecord("sso");
  const parsed = ssoSettingsSchema.parse(sanitizeSsoSettingsRecord(record));
  const decryptField = (field: string): string | null => {
    const raw = record[field];
    if (typeof raw !== "string" || raw.length === 0) {
      return null;
    }
    const value = safeDecryptSecret(raw, `sso.${field}`);
    return value !== null && value.length > 0 ? value : null;
  };
  const secrets = {
    entraId: decryptField("entraIdClientSecret"),
    google: decryptField("googleClientSecret"),
    oidc: decryptField("oidcClientSecret"),
  };

  return {
    settings: {
      ...parsed,
      entraIdSecretConfigured: secrets.entraId !== null,
      googleSecretConfigured: secrets.google !== null,
      oidcSecretConfigured: secrets.oidc !== null,
    },
    secrets,
  };
}

// Safe-for-client view mirroring getEmailSettings(): decrypted secrets never
// leave the server; only presence booleans do.
export async function getSsoSettings(): Promise<SsoSettingsView> {
  return (await getSsoSettingsWithSecrets()).settings;
}

// Accepts a partial update: stored values are merged over so untouched
// fields (including provider toggles for other providers) survive, and blank
// secret inputs keep the stored secret (persistCategory skips empty secrets).
export async function updateSsoSettings(
  input: Partial<SsoSettings> & {
    entraIdClientSecret?: string;
    googleClientSecret?: string;
    oidcClientSecret?: string;
  },
): Promise<void> {
  const {
    entraIdClientSecret,
    googleClientSecret,
    oidcClientSecret,
    ...settingsInput
  } = input;
  for (const secret of [
    entraIdClientSecret,
    googleClientSecret,
    oidcClientSecret,
  ]) {
    if (
      typeof secret === "string" &&
      secret.length > SSO_CLIENT_SECRET_MAX_LENGTH
    ) {
      throw new Error("SSO client secret is too long.");
    }
  }
  const record = await readCategoryRecord("sso");
  const merged = ssoSettingsSchema.parse(sanitizeSsoSettingsRecord(record));
  const next = ssoSettingsSchema.parse({ ...merged, ...settingsInput });
  await persistCategory(
    "sso",
    {
      ...next,
      ...(entraIdClientSecret !== undefined ? { entraIdClientSecret } : {}),
      ...(googleClientSecret !== undefined ? { googleClientSecret } : {}),
      ...(oidcClientSecret !== undefined ? { oidcClientSecret } : {}),
    } as unknown as Record<string, unknown>,
    SSO_SECRET_FIELDS,
  );
}

// Decrypts a provider's stored client secret on demand (auth provider build
// time). Returns null when unset or undecryptable — the provider then stays
// disabled rather than failing the whole auth config.
export async function getSsoSecret(
  provider: "entraId" | "google" | "oidc",
): Promise<string | null> {
  const key = SSO_SECRET_KEYS[provider];
  const row = await prisma.appSetting.findUnique({ where: { key } });
  if (!row || typeof row.value !== "string" || row.value.length === 0) {
    return null;
  }
  return safeDecryptSecret(row.value, key);
}

const BREAK_GLASS_KEY = "sso.breakGlassHash";
const BREAK_GLASS_GRANT_KEY = "sso.breakGlassGrantUntil";
const BREAK_GLASS_GRANT_TTL_MS = 15 * 60 * 1000;

type BreakGlassRecord = {
  hash: string;
  createdAt?: string;
  // Older records stored a 24-hour expiry from generation; honour it so
  // upgrading never resurrects an already-expired URL.
  expiresAt?: string;
  consumed?: boolean;
};

type BreakGlassGrantRecord = {
  until: string;
  keyHash: string;
};

export type BreakGlassStatus = {
  active: boolean;
  createdAt: string | null;
  expiresAt: string | null;
};

function parseActiveBreakGlassRecord(
  value: unknown,
): (BreakGlassRecord & { hash: string }) | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<BreakGlassRecord>;
  if (record.consumed === true || typeof record.hash !== "string") {
    return null;
  }
  if (record.expiresAt !== undefined) {
    const expiresAt =
      typeof record.expiresAt === "string"
        ? Date.parse(record.expiresAt)
        : Number.NaN;
    if (Number.isNaN(expiresAt) || expiresAt < Date.now()) {
      return null;
    }
  }
  return {
    hash: record.hash,
    ...(typeof record.createdAt === "string"
      ? { createdAt: record.createdAt }
      : {}),
    ...(typeof record.expiresAt === "string"
      ? { expiresAt: record.expiresAt }
      : {}),
  };
}

function parseActiveBreakGlassGrant(
  value: unknown,
): BreakGlassGrantRecord | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<BreakGlassGrantRecord>;
  if (typeof record.until !== "string" || typeof record.keyHash !== "string") {
    return null;
  }
  const until = Date.parse(record.until);
  if (Number.isNaN(until) || until <= Date.now()) return null;
  return { until: record.until, keyHash: record.keyHash };
}

async function readActiveBreakGlassRecord() {
  const row = await prisma.appSetting.findUnique({
    where: { key: BREAK_GLASS_KEY },
  });
  return parseActiveBreakGlassRecord(row?.value);
}

// Generates a recovery-key record that remains valid until a successful local
// sign-in in SSO-only mode or replacement. Replacing it revokes the old hash
// and clears any active grant atomically. Returns the creation timestamp.
export async function setBreakGlassHash(hash: string): Promise<string> {
  const createdAt = new Date().toISOString();
  const record = { hash, createdAt, consumed: false };
  await prisma.$transaction([
    prisma.appSetting.upsert({
      where: { key: BREAK_GLASS_KEY },
      update: { value: record, category: "sso" },
      create: { key: BREAK_GLASS_KEY, category: "sso", value: record },
    }),
    prisma.appSetting.deleteMany({ where: { key: BREAK_GLASS_GRANT_KEY } }),
  ]);
  return createdAt;
}

// Returns the stored hash while the recovery URL is unconsumed and not a
// legacy record past its old expiry.
export async function getBreakGlassHash(): Promise<string | null> {
  const record = await readActiveBreakGlassRecord();
  return record?.hash ?? null;
}

export async function getBreakGlassStatus(): Promise<BreakGlassStatus> {
  const record = await readActiveBreakGlassRecord();
  if (!record) {
    return { active: false, createdAt: null, expiresAt: null };
  }
  return {
    active: true,
    createdAt: record.createdAt ?? null,
    expiresAt: record.expiresAt ?? null,
  };
}

// Mints a short-lived grant when a valid break-glass URL is opened in
// SSO-only mode. The grant is bound to the recovery key revision (bcrypt
// hash); replacing the key makes it unusable. Server-side and time-boxed, so
// it can't be forged by a client (unlike a cookie).
export async function setBreakGlassGrant(
  expectedKeyHash: string,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.appSetting.findUnique({
      where: { key: BREAK_GLASS_KEY },
    });
    const active = parseActiveBreakGlassRecord(row?.value);
    if (!active || active.hash !== expectedKeyHash) {
      return false;
    }
    const record: BreakGlassGrantRecord = {
      until: new Date(Date.now() + BREAK_GLASS_GRANT_TTL_MS).toISOString(),
      keyHash: expectedKeyHash,
    };
    await tx.appSetting.upsert({
      where: { key: BREAK_GLASS_GRANT_KEY },
      update: { value: record, category: "sso" },
      create: { key: BREAK_GLASS_GRANT_KEY, category: "sso", value: record },
    });
    return true;
  });
}

// Returns the key revision bound to the current unexpired grant, only while it
// still matches the active recovery key. Returns null otherwise.
export async function getBreakGlassGrant(): Promise<string | null> {
  const row = await prisma.appSetting.findUnique({
    where: { key: BREAK_GLASS_GRANT_KEY },
  });
  const grant = parseActiveBreakGlassGrant(row?.value);
  if (!grant) return null;
  const active = await readActiveBreakGlassRecord();
  if (!active || active.hash !== grant.keyHash) return null;
  return grant.keyHash;
}

// Atomically consumes the active recovery URL and closes its grant after a
// successful SSO-only local sign-in. The update is conditional on the exact
// key revision that was verified, so rotation or a concurrent login can never
// burn a replacement key or reuse a burned one.
export async function consumeBreakGlassHash(
  expectedKeyHash: string,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const grantRow = await tx.appSetting.findUnique({
      where: { key: BREAK_GLASS_GRANT_KEY },
    });
    const grant = parseActiveBreakGlassGrant(grantRow?.value);
    if (!grant || grant.keyHash !== expectedKeyHash) {
      await tx.appSetting.deleteMany({
        where: { key: BREAK_GLASS_GRANT_KEY },
      });
      return false;
    }
    const affected = await tx.$executeRaw`
      UPDATE app_settings
      SET value = jsonb_set(value, '{consumed}', 'true')
      WHERE key = ${BREAK_GLASS_KEY}
        AND value->>'hash' = ${expectedKeyHash}
        AND (value->>'consumed')::boolean IS NOT TRUE
    `;
    await tx.appSetting.deleteMany({
      where: { key: BREAK_GLASS_GRANT_KEY },
    });
    return affected > 0;
  });
}

export async function clearBreakGlassGrant(): Promise<void> {
  await prisma.appSetting.deleteMany({ where: { key: BREAK_GLASS_GRANT_KEY } });
}
