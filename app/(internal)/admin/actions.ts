"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getFormatter, getTranslations } from "next-intl/server";

import { env } from "@/lib/env";
import { requirePermission, getCurrentUser } from "@/lib/auth";
import {
  generateBreakGlassToken,
  hashBreakGlassToken,
} from "@/lib/break-glass";
import { PERMISSIONS } from "@/lib/permissions";
import { parsePageWidth } from "@/lib/page-width";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import {
  createDocument,
  createDocumentVersion,
  setDocumentEnabled,
  deleteDocument,
  getAgreementDocumentById,
} from "@/lib/db/agreements";
import {
  getAppearanceSettings,
  getOrganizationSettings,
  getEmailSettings,
  getStorageSettings,
  getSsoSettings,
  updateOperationsSettings,
  updateOrganizationSettings,
  updateAppearanceSettings,
  updateStorageSettings,
  updateAuditRetention,
  updateEmailLogRetention,
  updateEmailSettings,
  updateCronSettings,
  updateMembershipsSettings,
  updateCommunicationsSettings,
  updateEmailTemplateFields,
  updateSsoSettings,
  setBreakGlassHash,
  updateFileSettings,
  saveStorageTestResult,
} from "@/lib/settings";
import { parseExtensionList } from "@/lib/settings/file-settings";
import { isPrismaNotFoundError } from "@/lib/prisma-errors";
import {
  DESCRIPTION_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  TITLE_MAX_LENGTH,
} from "@/lib/schemas/limits";
import {
  appearanceSettingsSchema,
  EMAIL_TEMPLATE_BODY_MAX_LENGTH,
  EMAIL_TEMPLATE_SUBJECT_MAX_LENGTH,
  emailTemplateSchema,
  fileSettingsSchema,
  organizationSettingsSchema,
  storageSettingsSchema,
  ssoSettingsSchema,
  SSO_CLIENT_SECRET_MAX_LENGTH,
  membershipsSettingsSchema,
  communicationsSettingsSchema,
  type EmailTemplateSettings,
} from "@/lib/settings/schema";
import {
  EDITABLE_TEMPLATE_KEYS,
  buildSampleTemplateTokens,
  isEditableTemplateKey,
} from "@/lib/settings/email-templates";
import { storage } from "@/lib/storage";
import {
  isDangerousUploadMime,
  validateMagicBytes,
} from "@/lib/upload-validation";

const ALLOWED_LOGO_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "webp"]);

// Shared logo-upload gate: size limit, image MIME, extension allowlist,
// magic bytes. Returns the storage key, or an error message for the form.
async function storeLogoUpload(
  file: File,
  translate: (key: string) => string,
): Promise<{ key: string } | { error: string }> {
  if (file.size > 2 * 1024 * 1024) {
    return { error: translate("errors.logoTooLarge") };
  }
  if (!file.type.startsWith("image/") || isDangerousUploadMime(file.type)) {
    return { error: translate("errors.logoNotImage") };
  }
  // The declared MIME type is client-controlled, so the extension
  // allowlist and magic bytes are the real gate. SVG is excluded outright:
  // it is scriptable and is served inline from this origin.
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_LOGO_EXTENSIONS.has(ext)) {
    return { error: translate("errors.logoType") };
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!validateMagicBytes(ext, buffer)) {
    return { error: translate("errors.logoContent") };
  }
  const fileName = `logo-${randomBytes(8).toString("hex")}.${ext}`;
  await storage.save(fileName, buffer);
  return { key: fileName };
}

export type SettingsActionState =
  { ok: boolean; message: string; resetToken?: string } | undefined;

export async function saveOrganizationSettings(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.general");

  const existingOrganization = await getOrganizationSettings();
  const learningEnabled =
    formData.get("learningEnabledPresent") === "1"
      ? formData.get("learningEnabled") === "on"
      : existingOrganization.learningEnabled;
  const parsed = organizationSettingsSchema.safeParse({
    name: formData.get("name"),
    supportEmail: formData.get("supportEmail") ?? "",
    defaultCountry: String(formData.get("defaultCountry") ?? "").toUpperCase(),
    defaultLocale: formData.get("defaultLocale") ?? "en",
    learningEnabled,
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: translate("invalid"),
    };
  }

  const hasBookingFields =
    formData.has("bookingHeadline") || formData.has("bookingDescription");
  const bookingHeadline = String(formData.get("bookingHeadline") ?? "").trim();
  const bookingDescription = String(
    formData.get("bookingDescription") ?? "",
  ).trim();

  await updateOrganizationSettings(parsed.data);
  if (hasBookingFields) {
    const appearance = await getAppearanceSettings();
    const defaults = appearanceSettingsSchema.parse({});
    await updateAppearanceSettings({
      ...appearance,
      bookingHeadline:
        bookingHeadline.length > 0
          ? bookingHeadline.slice(0, 120)
          : defaults.bookingHeadline,
      bookingDescription: bookingDescription.slice(0, 300),
    });
  }

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "organization",
      {
        learningEnabled: parsed.data.learningEnabled,
      },
    );
    if (hasBookingFields) {
      await logAudit(
        user.id,
        AUDIT_ACTIONS.UPDATE_SETTINGS,
        "Setting",
        "appearance",
        {
          source: "general",
          fields: ["bookingHeadline", "bookingDescription"],
        },
      );
    }
  }
  return { ok: true, message: translate("saved") };
}

export async function saveAppearanceSettings(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.appearance");

  if (formData.get("resetToDefaults") === "true") {
    const appearance = await getAppearanceSettings();
    const defaults = appearanceSettingsSchema.parse({});
    await updateAppearanceSettings(defaults);
    for (const key of [appearance.logoKey, appearance.logoDarkKey]) {
      if (!key) continue;
      try {
        await storage.delete(key);
      } catch {
        // Best-effort; the orphan sweep cleans any leftovers.
      }
    }
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "appearance",
    );
    return {
      ok: true,
      message: translate("errors.reset"),
      resetToken: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    };
  }

  const primaryHex = (formData.get("primaryHex") as string) || "";
  const secondaryHex = (formData.get("secondaryHex") as string) || "";
  const borderRadius = parseInt(
    (formData.get("borderRadius") as string) || "10",
    10,
  );
  const pageWidth = parsePageWidth(formData.get("pageWidth") as string | null);

  if (primaryHex && !/^#[0-9a-fA-F]{6}$/.test(primaryHex)) {
    return {
      ok: false,
      message: translate("errors.invalidPrimary"),
    };
  }
  if (secondaryHex && !/^#[0-9a-fA-F]{6}$/.test(secondaryHex)) {
    return {
      ok: false,
      message: translate("errors.invalidSecondary"),
    };
  }

  const appearance = await getAppearanceSettings();
  const previousLogoKey = appearance.logoKey;
  const previousLogoDarkKey = appearance.logoDarkKey;
  let logoKey = previousLogoKey;
  let logoDarkKey = previousLogoDarkKey;
  const logoFile = formData.get("logoFile") as File | null;
  const logoDarkFile = formData.get("logoDarkFile") as File | null;
  const removeLogo = formData.get("removeLogo") === "true";
  const removeLogoDark = formData.get("removeLogoDark") === "true";

  if (removeLogo) {
    logoKey = "";
  } else if (logoFile && logoFile.size > 0) {
    const stored = await storeLogoUpload(logoFile, translate);
    if ("error" in stored) {
      return { ok: false, message: stored.error };
    }
    logoKey = stored.key;
  }

  if (removeLogoDark) {
    logoDarkKey = "";
  } else if (logoDarkFile && logoDarkFile.size > 0) {
    const stored = await storeLogoUpload(logoDarkFile, translate);
    if ("error" in stored) {
      return { ok: false, message: stored.error };
    }
    logoDarkKey = stored.key;
  }

  const emailLogoVariantRaw = String(formData.get("emailLogoVariant") ?? "");
  // "dark" only sticks when a dark logo exists (upload or already stored) —
  // otherwise the mailer would fall back to the primary pair anyway.
  const emailLogoVariant =
    emailLogoVariantRaw === "dark" && logoDarkKey ? "dark" : "primary";

  const bookingHeadline = String(formData.get("bookingHeadline") ?? "").trim();
  const bookingDescription = String(
    formData.get("bookingDescription") ?? "",
  ).trim();

  await updateAppearanceSettings({
    primaryHex: primaryHex || "",
    secondaryHex: secondaryHex || "",
    logoKey,
    logoDarkKey,
    emailLogoVariant,
    borderRadius:
      isNaN(borderRadius) || borderRadius < 0 || borderRadius > 16
        ? 10
        : borderRadius,
    pageWidth,
    bookingHeadline:
      bookingHeadline.length > 0
        ? bookingHeadline.slice(0, 120)
        : "Book a free trial class",
    bookingDescription: bookingDescription.slice(0, 300),
  });

  // Old files are removed only after the settings write succeeds, so a
  // failure mid-save never orphans the still-referenced logos (the sweep is
  // the backstop either way).
  for (const [previous, current] of [
    [previousLogoKey, logoKey],
    [previousLogoDarkKey, logoDarkKey],
  ] as const) {
    if (previous && previous !== current) {
      try {
        await storage.delete(previous);
      } catch {
        // Best-effort; orphan-sweep cron cleans any leftovers.
      }
    }
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_SETTINGS,
    "Setting",
    "appearance",
  );
  return { ok: true, message: translate("errors.saved") };
}

// The former grab-bag saveOperationsSettings action, split four ways so each
// admin page owns exactly one save. All four write the same operations /
// cron settings keys as before — no schema change, only focused edits.

export async function saveSignInSecuritySettings(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.signIn.errors");

  const parsePositiveInt = (
    value: FormDataEntryValue | null,
    fallback: number,
  ) => {
    const parsed = parseInt(String(value ?? ""), 10);
    return Number.isNaN(parsed) || parsed < 0 ? fallback : parsed;
  };

  const loginRateLimitPerMin = parsePositiveInt(
    formData.get("loginRateLimit"),
    10,
  );
  const sessionTimeoutMinutes = parsePositiveInt(
    formData.get("sessionTimeoutMinutes"),
    30,
  );
  const passwordResetPerMin = parsePositiveInt(
    formData.get("passwordResetPerMin"),
    1,
  );
  const breakGlassPerMin = parsePositiveInt(
    formData.get("breakGlassPerMin"),
    10,
  );

  await updateOperationsSettings({
    loginRateLimitPerMin: Math.max(1, loginRateLimitPerMin),
    sessionTimeoutMinutes,
    passwordResetPerMin: Math.max(1, passwordResetPerMin),
    breakGlassPerMin: Math.max(1, breakGlassPerMin),
  });

  const user = await getCurrentUser();
  if (user)
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "sign-in",
    );
  return { ok: true, message: translate("sessionsSaved") };
}

export async function saveAuditRetentionSettings(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

  const parsed = parseInt(String(formData.get("auditRetention") ?? ""), 10);
  const auditRetentionDays = Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;

  await updateAuditRetention(auditRetentionDays);

  const user = await getCurrentUser();
  if (user)
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "audit-retention",
    );
  const translate = await getTranslations("Admin.audit.errors");
  return { ok: true, message: translate("retentionSaved") };
}

export async function saveEmailLogRetentionSettings(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

  const parsed = parseInt(String(formData.get("emailLogRetention") ?? ""), 10);
  const emailLogRetentionDays =
    Number.isNaN(parsed) || parsed < 0 ? 14 : parsed;

  await updateEmailLogRetention(emailLogRetentionDays);

  const user = await getCurrentUser();
  if (user)
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "email-log-retention",
    );
  const translate = await getTranslations("Admin.emailLog.errors");
  return { ok: true, message: translate("retentionSaved") };
}

export async function saveSchedulingSettings(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.scheduling.errors");

  const internalSchedulerEnabled =
    formData.get("internalSchedulerEnabled") === "on";

  await updateCronSettings({ internalSchedulerEnabled });

  const user = await getCurrentUser();
  if (user)
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "scheduling",
    );
  return { ok: true, message: translate("saved") };
}

export async function saveEmailSettings(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translateForm = await getTranslations("Admin.email.form");
  const translateErrors = await getTranslations("Admin.email.errors");

  const { emailSettingsSchema } = await import("@/lib/settings/schema");
  const parsed = emailSettingsSchema.safeParse({
    smtpHost: formData.get("smtpHost") ?? "",
    smtpPort: formData.get("smtpPort") ?? 587,
    smtpUser: formData.get("smtpUser") ?? "",
    fromAddress: formData.get("fromAddress") ?? "",
    fromName: formData.get("fromName") ?? "",
    smtpPassword: formData.get("smtpPassword") ?? "",
    smtpAuthType: formData.get("smtpAuthType") || "basic",
    smtpOAuth2Provider: formData.get("smtpOAuth2Provider") || "google",
    smtpOAuth2ClientId: formData.get("smtpOAuth2ClientId") ?? "",
    smtpOAuth2Tenant: formData.get("smtpOAuth2Tenant") ?? "",
    smtpOAuth2ClientSecret: formData.get("smtpOAuth2ClientSecret") ?? "",
    smtpOAuth2RefreshToken: formData.get("smtpOAuth2RefreshToken") ?? "",
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: translateErrors("invalid"),
    };
  }

  // OAuth2 mode requires its credential set; refuse the combination instead
  // of letting every send fall back to basic auth with a stale password.
  // A stored secret/refresh token stays valid when its field is left blank
  // (the form never re-submits secrets it already holds).
  if (parsed.data.smtpAuthType === "oauth2") {
    const currentEmail = await getEmailSettings();
    const missing = [
      !parsed.data.smtpUser ? translateForm("user") : null,
      !parsed.data.smtpOAuth2ClientId ? translateForm("oauthClientId") : null,
      !parsed.data.smtpOAuth2ClientSecret &&
      !formData.get("smtpOAuth2ClientSecret") &&
      !currentEmail.smtpOAuth2ClientSecretConfigured
        ? translateForm("clientSecret")
        : null,
      !parsed.data.smtpOAuth2RefreshToken &&
      !formData.get("smtpOAuth2RefreshToken") &&
      !currentEmail.smtpOAuth2RefreshTokenConfigured
        ? translateForm("refreshToken")
        : null,
    ].filter(Boolean);
    if (missing.length > 0) {
      return {
        ok: false,
        message: translateErrors("oauthMissing", {
          fields: missing.join(", "),
        }),
      };
    }
  }

  await updateEmailSettings(parsed.data);
  const user = await getCurrentUser();
  if (user)
    await logAudit(user.id, AUDIT_ACTIONS.UPDATE_SETTINGS, "Setting", "email");
  return { ok: true, message: translateErrors("saved") };
}

export async function sendTestEmailAction(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  void previousState;
  const user = await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.email.test");
  const recipient = String(formData.get("recipient") ?? "").trim();
  if (!z.email().safeParse(recipient).success) {
    return { ok: false, message: translate("invalidRecipient") };
  }

  const { sendTestEmail } = await import("@/lib/email/mailer");
  const result = await sendTestEmail(recipient, user.id);
  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_SETTINGS,
    "Setting",
    "email.test",
    {
      delivered: result.ok,
    },
  );
  if (result.ok) {
    return { ok: true, message: translate("sent") };
  }
  return {
    ok: false,
    message: translate("failed", { detail: result.message }),
  };
}

export async function saveMembershipsSettings(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.memberships.errors");

  const parsed = membershipsSettingsSchema.safeParse({
    currency: formData.get("currency") ?? "USD",
    invoiceDueDays: formData.get("invoiceDueDays") ?? 14,
    suspendAfterOverdueDays: formData.get("suspendAfterOverdueDays") ?? 30,
    autoGenerateInvoices: formData.get("autoGenerateInvoices") === "on",
    taxRatePercent: formData.get("taxRatePercent") ?? 0,
    taxLabel: formData.get("taxLabel") ?? "Tax",
    blockCheckinOnOutstandingAgreements:
      formData.get("blockCheckinOnOutstandingAgreements") === "on",
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: translate("invalid"),
    };
  }

  await updateMembershipsSettings(parsed.data);
  const user = await getCurrentUser();
  if (user)
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "memberships",
    );
  return { ok: true, message: translate("saved") };
}

export async function saveCommunicationsSettings(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.communications.errors");

  const parsed = communicationsSettingsSchema.safeParse({
    classRemindersEnabled: formData.get("classRemindersEnabled") === "on",
    classReminderHoursBefore: formData.get("classReminderHoursBefore") ?? 24,
    paymentRemindersEnabled: formData.get("paymentRemindersEnabled") === "on",
    paymentReminderDaysBeforeDue:
      formData.get("paymentReminderDaysBeforeDue") ?? 3,
    paymentReminderOverdueDays: formData.get("paymentReminderOverdueDays") ?? 7,
    birthdayEmailsEnabled: formData.get("birthdayEmailsEnabled") === "on",
    trialFollowUpsEnabled: formData.get("trialFollowUpsEnabled") === "on",
    trialFollowUpDaysAfterJoin: formData.get("trialFollowUpDaysAfterJoin") ?? 3,
    bookingConfirmationsEnabled:
      formData.get("bookingConfirmationsEnabled") === "on",
    bookingStaffAlertsEnabled:
      formData.get("bookingStaffAlertsEnabled") === "on",
    bookingStaffAlertRecipients: String(
      formData.get("bookingStaffAlertRecipients") ?? "",
    )
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0),
    agreementRemindersEnabled:
      formData.get("agreementRemindersEnabled") === "on",
    verificationRemindersEnabled:
      formData.get("verificationRemindersEnabled") === "on",
    verificationReminderDaysBefore:
      formData.get("verificationReminderDaysBefore") ?? 60,
    verificationReminderRecipients: String(
      formData.get("verificationReminderRecipients") ?? "",
    )
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: translate("invalid"),
    };
  }

  await updateCommunicationsSettings(parsed.data);

  const user = await getCurrentUser();
  if (user)
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "communications",
    );
  return { ok: true, message: translate("saved") };
}

export async function saveEmailTemplatesAction(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.templates.errors");

  const templates: Partial<Record<keyof EmailTemplateSettings, string>> = {};
  for (const key of EDITABLE_TEMPLATE_KEYS) {
    for (const suffix of ["Subject", "Body"] as const) {
      const fieldName = `${key}${suffix}` as keyof EmailTemplateSettings;
      if (!formData.has(fieldName)) continue;
      templates[fieldName] = String(formData.get(fieldName) ?? "");
    }
  }

  // An empty subject or body would be sent as a blank email — reject it.
  const empty = Object.entries(templates).find(
    ([, value]) => (value ?? "").trim().length === 0,
  );
  if (empty || Object.keys(templates).length === 0) {
    return {
      ok: false,
      message: translate("empty"),
    };
  }
  const tooLong = Object.entries(templates).find(([key, value]) =>
    key.endsWith("Subject")
      ? (value ?? "").length > EMAIL_TEMPLATE_SUBJECT_MAX_LENGTH
      : (value ?? "").length > EMAIL_TEMPLATE_BODY_MAX_LENGTH,
  );
  if (tooLong) {
    return {
      ok: false,
      message: translate("tooLong"),
    };
  }

  await updateEmailTemplateFields(templates);

  const user = await getCurrentUser();
  if (user)
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "email-templates",
    );
  return { ok: true, message: translate("saved") };
}

export async function resetEmailTemplatesAction(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  void previousState;
  void formData;
  const user = await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.templates.errors");
  const defaults = emailTemplateSchema.parse({});
  const templateDefaults: Partial<Record<keyof EmailTemplateSettings, string>> =
    {};
  for (const key of EDITABLE_TEMPLATE_KEYS) {
    const subjectName = `${key}Subject` as keyof EmailTemplateSettings;
    const bodyName = `${key}Body` as keyof EmailTemplateSettings;
    templateDefaults[subjectName] = defaults[subjectName];
    templateDefaults[bodyName] = defaults[bodyName];
  }

  await updateEmailTemplateFields(templateDefaults);
  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_SETTINGS,
    "Setting",
    "email-templates.reset",
  );
  return { ok: true, message: translate("reset") };
}

// Sends one sample email through the real SMTP transport so the admin can
// verify templates render correctly before enabling reminders.
export async function sendCommunicationSampleAction(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.templates.errors");

  const recipientRaw = String(formData.get("recipient") ?? "").trim();
  if (
    recipientRaw.length > EMAIL_MAX_LENGTH ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientRaw)
  ) {
    return { ok: false, message: translate("invalidRecipient") };
  }

  const templateKeyRaw = String(formData.get("templateKey") ?? "classReminder");
  const templateKey = isEditableTemplateKey(templateKeyRaw)
    ? templateKeyRaw
    : "classReminder";

  const { sendEmail } = await import("@/lib/email/mailer");
  const translateEmail = await getTranslations("Email");
  const organization = await getOrganizationSettings();
  const tokens = buildSampleTemplateTokens(templateKey, organization.name, {
    studentName: translateEmail("sampleStudent"),
    className: translateEmail("sampleClass"),
    classTime: translateEmail("sampleClassTime"),
    bookingFor: translateEmail("bookingStaff.childWithGuardian", {
      guardian: translateEmail("sampleStudent"),
    }),
    contact: "sample@example.com",
  });
  const result = await sendEmail(recipientRaw, templateKey, tokens);

  if (result.ok) {
    const user = await getCurrentUser();
    if (user)
      await logAudit(
        user.id,
        AUDIT_ACTIONS.UPDATE_SETTINGS,
        "Setting",
        "communications.sample",
      );
    return { ok: true, message: translate("sampleSent") };
  }
  return {
    ok: false,
    message: translate("sampleFailed"),
  };
}

export async function saveAgreementDocumentAction(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.documents.errors");

  const documentId = String(formData.get("documentId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const bodyMarkdown = String(formData.get("bodyMarkdown") ?? "");
  if (!title) {
    return { ok: false, message: translate("titleRequired") };
  }
  if (title.length > TITLE_MAX_LENGTH) {
    return { ok: false, message: translate("titleTooLong") };
  }
  if (bodyMarkdown.trim().length === 0) {
    return { ok: false, message: translate("bodyRequired") };
  }
  if (bodyMarkdown.length > DESCRIPTION_MAX_LENGTH) {
    return { ok: false, message: translate("bodyTooLong") };
  }

  const user = await getCurrentUser();
  const createdById = user?.id ?? null;

  let version: number;
  try {
    if (documentId) {
      version = await createDocumentVersion({
        documentId,
        title,
        bodyMarkdown,
        createdById,
      });
    } else {
      const created = await createDocument({
        title,
        bodyMarkdown,
        createdById,
      });
      version = created.version;
    }
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "Document not found.") {
      return { ok: false, message: translate("notFound") };
    }
    throw error;
  }
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      `agreement.${title.toLowerCase().slice(0, 40)}.v${version}`,
    );
  }
  return {
    ok: true,
    message:
      version === 0 ? translate("added") : translate("saved", { version }),
    resetToken: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  };
}

export async function toggleAgreementDocumentAction(formData: FormData) {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const documentId = String(formData.get("documentId") ?? "");
  const enabled = formData.get("enabled") === "on";
  if (!documentId) return;
  try {
    await setDocumentEnabled(documentId, enabled);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) return;
    throw error;
  }
  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      `agreement.${documentId}.${enabled ? "enabled" : "disabled"}`,
    );
  }
  revalidatePath("/admin/documents");
}

export async function deleteAgreementDocumentAction(formData: FormData) {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const documentId = String(formData.get("documentId") ?? "");
  if (!documentId) return;
  const document = await getAgreementDocumentById(documentId);
  if (!document) return;
  try {
    await deleteDocument(documentId);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) return;
    throw error;
  }
  const user = await getCurrentUser();
  if (user && document) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      `agreement.${document.title.toLowerCase().slice(0, 40)}.deleted`,
    );
  }
  revalidatePath("/admin/documents");
}

export async function testStorageConnectionAction(
  _previousState: { ok: boolean; message: string } | undefined,
  _formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  const actor = await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.storage.errors");
  const savedSettings = await getStorageSettings();
  let result: { ok: boolean; message: string };

  // Probes the SAVED storage configuration (save before testing): write a
  // small file, read it back, compare, then delete it.
  try {
    const { getStorage } = await import("@/lib/storage");
    const storage = await getStorage();
    const key = `healthcheck/probe-${Date.now()}.txt`;
    const payload = Buffer.from("mitch-dojo storage probe");
    await storage.save(key, payload);
    const readBack = Buffer.from(await storage.read(key));
    await storage.delete(key).catch(() => undefined);
    result = readBack.equals(payload)
      ? { ok: true, message: translate("testOk") }
      : { ok: false, message: translate("testMismatch") };
  } catch (error: unknown) {
    result = {
      ok: false,
      message: translate("testFailed", {
        detail: error instanceof Error ? error.message : String(error),
      }),
    };
  }

  await saveStorageTestResult({
    ok: result.ok,
    testedAt: new Date().toISOString(),
    provider: savedSettings.provider,
  });
  await logAudit(
    actor.id,
    AUDIT_ACTIONS.UPDATE_SETTINGS,
    "Setting",
    "storage.test",
    {
      ok: result.ok,
    },
  );
  return result;
}

export async function saveFileSettingsAction(
  _previousState: { ok: boolean; message: string } | undefined,
  formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.storage.file");
  const parsed = fileSettingsSchema.safeParse({
    maxUploadMb: formData.get("maxUploadMb") ?? 20,
    allowedExtensions: parseExtensionList(
      String(formData.get("allowedExtensions") ?? ""),
    ),
  });
  if (!parsed.success) {
    return { ok: false, message: translate("invalid") };
  }
  await updateFileSettings(parsed.data);
  const user = await getCurrentUser();
  if (user) {
    await logAudit(user.id, AUDIT_ACTIONS.UPDATE_SETTINGS, "Setting", "files");
  }
  return { ok: true, message: translate("saved") };
}

export async function saveStorageSettings(
  _previousState: { ok: boolean; message: string } | undefined,
  formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.storage.errors");

  const existing = await getStorageSettings();
  const raw: Record<string, string> = {
    provider: String(formData.get("provider") ?? "local"),
    s3Bucket: String(formData.get("s3Bucket") ?? ""),
    s3Region: String(formData.get("s3Region") ?? ""),
    s3AccessKeyId: String(formData.get("s3AccessKeyId") ?? ""),
    s3SecretAccessKey: String(formData.get("s3SecretAccessKey") ?? ""),
    azureConnectionString: String(formData.get("azureConnectionString") ?? ""),
    azureContainerName: String(formData.get("azureContainerName") ?? ""),
  };

  if (raw.s3SecretAccessKey === "" && existing) {
    raw.s3SecretAccessKey =
      (existing as unknown as Record<string, string>).s3SecretAccessKey ?? "";
  }
  if (raw.azureConnectionString === "" && existing) {
    raw.azureConnectionString =
      (existing as unknown as Record<string, string>).azureConnectionString ??
      "";
  }

  const parsed = storageSettingsSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      message: translate("invalid"),
    };
  }

  // Refuse an incomplete cloud config: it would save "successfully" while
  // every write silently fell back to local disk, so objects appear missing.
  // Stored secrets were merged above, so a blank field here is genuinely
  // missing rather than "unchanged".
  if (
    parsed.data.provider === "s3" &&
    (!parsed.data.s3Bucket ||
      !parsed.data.s3Region ||
      !parsed.data.s3AccessKeyId ||
      !parsed.data.s3SecretAccessKey)
  ) {
    return {
      ok: false,
      message: translate("incompleteS3"),
    };
  }
  if (
    parsed.data.provider === "azure" &&
    (!parsed.data.azureConnectionString || !parsed.data.azureContainerName)
  ) {
    return {
      ok: false,
      message: translate("incompleteAzure"),
    };
  }

  await updateStorageSettings(parsed.data);

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "storage",
    );
  }

  return { ok: true, message: translate("saved") };
}

export async function saveSsoSettings(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.signIn.errors");

  const roleIdRaw = String(formData.get("autoProvisionRoleId") ?? "").trim();
  const update = {
    entraIdEnabled: formData.get("entraIdEnabled") === "on",
    entraIdClientId: String(formData.get("entraIdClientId") ?? "").trim(),
    entraIdClientSecret: String(formData.get("entraIdClientSecret") ?? ""),
    googleEnabled: formData.get("googleEnabled") === "on",
    googleClientId: String(formData.get("googleClientId") ?? "").trim(),
    googleClientSecret: String(formData.get("googleClientSecret") ?? ""),
    oidcEnabled: formData.get("oidcEnabled") === "on",
    oidcName: String(formData.get("oidcName") ?? "").trim(),
    oidcIssuer: String(formData.get("oidcIssuer") ?? "").trim(),
    oidcClientId: String(formData.get("oidcClientId") ?? "").trim(),
    oidcClientSecret: String(formData.get("oidcClientSecret") ?? ""),
    autoProvisionRoleId: roleIdRaw,
    allowedDomain: String(formData.get("allowedDomain") ?? "")
      .trim()
      .replace(/^@/, "")
      .toLowerCase(),
    disableLocalAuth: formData.get("disableLocalAuth") === "on",
  };

  const parsedSso = ssoSettingsSchema.safeParse(update);
  const secretsTooLong = [
    update.entraIdClientSecret,
    update.googleClientSecret,
    update.oidcClientSecret,
  ].some((secret) => secret.length > SSO_CLIENT_SECRET_MAX_LENGTH);
  if (!parsedSso.success || secretsTooLong) {
    return { ok: false, message: translate("invalid") };
  }

  // Anti-lock-out guard: refusing to save SSO-only mode with zero fully
  // configured providers (the login page would ignore the flag, but the
  // setting should never silently diverge from reality).
  const existingSso = await getSsoSettings();
  const anyProviderReady =
    (update.entraIdEnabled &&
      update.entraIdClientId &&
      (existingSso.entraIdSecretConfigured ||
        update.entraIdClientSecret.trim().length > 0)) ||
    (update.googleEnabled &&
      update.googleClientId &&
      (existingSso.googleSecretConfigured ||
        update.googleClientSecret.trim().length > 0)) ||
    (update.oidcEnabled &&
      update.oidcIssuer &&
      update.oidcClientId &&
      (existingSso.oidcSecretConfigured ||
        update.oidcClientSecret.trim().length > 0));
  if (update.disableLocalAuth && !anyProviderReady) {
    return {
      ok: false,
      message: translate("requiresProvider"),
    };
  }

  await updateSsoSettings({
    ...parsedSso.data,
    entraIdClientSecret: update.entraIdClientSecret,
    googleClientSecret: update.googleClientSecret,
    oidcClientSecret: update.oidcClientSecret,
  });
  const user = await getCurrentUser();
  if (user) {
    await logAudit(user.id, AUDIT_ACTIONS.UPDATE_SETTINGS, "Setting", "sso");
  }

  return { ok: true, message: translate("ssoSaved") };
}

export type BreakGlassUrlState =
  | { ok: true; url: string; createdAt: string; createdAtLabel: string }
  | { ok: false; message: string }
  | undefined;

// Generates a fresh break-glass recovery URL. Regenerating revokes the
// previous token and clears any active local-sign-in grant; the URL is
// returned exactly once — only its bcrypt hash is persisted.
export async function generateBreakGlassUrlAction(
  _previousState: BreakGlassUrlState,
  _formData: FormData,
): Promise<BreakGlassUrlState> {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

  const token = generateBreakGlassToken();
  const createdAt = await setBreakGlassHash(await hashBreakGlassToken(token));
  const formatter = await getFormatter();
  const createdAtLabel = formatter.dateTime(new Date(createdAt), {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const user = await getCurrentUser();
  if (user) {
    await logAudit(
      user.id,
      AUDIT_ACTIONS.UPDATE_SETTINGS,
      "Setting",
      "sso.breakGlass",
    );
  }

  return {
    ok: true,
    url: `${env.APP_URL}/login?breakGlass=${token}`,
    createdAt,
    createdAtLabel,
  };
}
