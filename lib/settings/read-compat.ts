import { DEFAULT_CURRENCY_CODE, normalizeCurrencyCode } from "./currency";

// Settings rows written before input caps were introduced may contain longer
// values than the write schemas now allow. Reads clamp those legacy values so
// an upgrade never crashes every page that loads settings; the write schemas
// still reject new over-long input.

type ClampRule = { max: number; fallback?: "empty" };

function clampStrings(
  record: Record<string, unknown>,
  rules: Record<string, ClampRule>,
): Record<string, unknown> {
  const sanitized = { ...record };
  for (const [field, rule] of Object.entries(rules)) {
    const value = sanitized[field];
    if (typeof value === "string" && value.length > rule.max) {
      sanitized[field] =
        rule.fallback === "empty" ? "" : value.slice(0, rule.max);
    }
  }
  return sanitized;
}

function clampRecipientList(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .filter((entry) => entry.length <= 254)
    .slice(0, 20);
}

export function sanitizeOrganizationSettingsRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  return clampStrings(record, {
    name: { max: 120 },
    supportEmail: { max: 254, fallback: "empty" },
  });
}

export function sanitizeEmailSettingsRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  return clampStrings(record, {
    smtpHost: { max: 255 },
    smtpUser: { max: 255 },
    fromName: { max: 120 },
    fromAddress: { max: 254, fallback: "empty" },
    smtpOAuth2ClientId: { max: 255 },
    smtpOAuth2Tenant: { max: 255 },
  });
}

export function sanitizeEmailTemplateRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const sanitized = { ...record };
  for (const [field, value] of Object.entries(sanitized)) {
    if (typeof value !== "string") continue;
    const max = field.endsWith("Subject")
      ? 200
      : field.endsWith("Body")
        ? 20_000
        : 0;
    if (max > 0 && value.length > max) {
      sanitized[field] = value.slice(0, max);
    }
  }
  return sanitized;
}

export function sanitizeAppearanceSettingsRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  return clampStrings(record, {
    logoKey: { max: 512 },
    logoDarkKey: { max: 512 },
    bookingHeadline: { max: 120 },
    bookingDescription: { max: 300 },
  });
}

export function sanitizeStorageSettingsRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  return clampStrings(record, {
    s3Bucket: { max: 255 },
    s3Region: { max: 64 },
    s3AccessKeyId: { max: 255 },
    azureContainerName: { max: 255 },
  });
}

export function sanitizeMembershipsSettingsRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const sanitized = { ...record };
  if (sanitized.currency !== undefined) {
    const raw = sanitized.currency;
    sanitized.currency =
      typeof raw === "string"
        ? normalizeCurrencyCode(raw)
        : DEFAULT_CURRENCY_CODE;
  }
  return sanitized;
}

export function sanitizeCommunicationsSettingsRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const sanitized = { ...record };
  if (sanitized.verificationReminderRecipients !== undefined) {
    sanitized.verificationReminderRecipients = clampRecipientList(
      sanitized.verificationReminderRecipients,
    );
  }
  if (sanitized.bookingStaffAlertRecipients !== undefined) {
    sanitized.bookingStaffAlertRecipients = clampRecipientList(
      sanitized.bookingStaffAlertRecipients,
    );
  }
  return sanitized;
}

export function sanitizeSsoSettingsRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  return clampStrings(record, {
    entraIdClientId: { max: 255 },
    googleClientId: { max: 255 },
    oidcName: { max: 120 },
    oidcIssuer: { max: 500 },
    oidcClientId: { max: 255 },
    autoProvisionRoleId: { max: 64 },
    allowedDomain: { max: 253, fallback: "empty" },
  });
}
