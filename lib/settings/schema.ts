import { z } from "zod";

import { EMAIL_MAX_LENGTH } from "@/lib/schemas/limits";
import { isValidHexColor } from "@/lib/theme-colors";

import { LOCALES, defaultLocale as fallbackLocale } from "../i18n/config";
import { isValidCountryCode } from "../countries";
import { CURRENCY_CODE_PATTERN, DEFAULT_CURRENCY_CODE } from "./currency";
import { isSupportedUploadExtension } from "./file-settings";

export const organizationSettingsSchema = z.object({
  name: z
    .string()
    .max(120, "Organization name must be 120 characters or fewer")
    .min(1, "Organization name is required")
    .default("My Dojo"),
  supportEmail: z
    .union([
      z.literal(""),
      z.email("Enter a valid email address").max(EMAIL_MAX_LENGTH),
    ])
    .default(""),
  // Default country (ISO 3166-1 alpha-2) preselected on the student form's
  // address section. Empty = no preselection.
  defaultCountry: z
    .string()
    .refine(
      (value) => value.length === 0 || isValidCountryCode(value),
      "Use a valid ISO country code",
    )
    .default(""),
  // Language visitors and staff see unless they choose another one with the
  // language selector.
  defaultLocale: z.enum(LOCALES).default(fallbackLocale),
  // Curriculum portal switch. Member portal accounts, invitations and sign-in
  // stay independent of this setting.
  learningEnabled: z.boolean().default(true),
});

export type OrganizationSettings = z.infer<typeof organizationSettingsSchema>;

export const emailSettingsSchema = z.object({
  smtpHost: z.string().max(255).default(""),
  smtpPort: z.coerce.number().int().min(1).max(65535).default(587),
  smtpUser: z.string().max(255).default(""),
  fromAddress: z
    .union([
      z.literal(""),
      z.email("Enter a valid email address").max(EMAIL_MAX_LENGTH),
    ])
    .default(""),
  fromName: z.string().max(120).default("My Dojo"),
  smtpPassword: z.string().max(1024).default(""),
  // SMTP authentication mode. "basic" = username/password; "oauth2" =
  // XOAUTH2 (refresh-token grant) for providers like Gmail and Microsoft 365
  // that deprecated basic-auth SMTP.
  smtpAuthType: z.enum(["basic", "oauth2"]).default("basic"),
  smtpOAuth2Provider: z.enum(["google", "microsoft"]).default("google"),
  smtpOAuth2ClientId: z.string().max(255).default(""),
  // Microsoft-only: tenant ID builds the token endpoint and the SMTP scope.
  smtpOAuth2Tenant: z.string().max(255).default(""),
  smtpOAuth2ClientSecret: z.string().max(2048).default(""),
  smtpOAuth2RefreshToken: z.string().max(4096).default(""),
});

export type EmailSettings = z.infer<typeof emailSettingsSchema>;

export const fileSettingsSchema = z.object({
  maxUploadMb: z.coerce.number().int().min(1).max(200).default(20),
  allowedExtensions: z
    .array(
      z
        .string()
        .regex(/^[a-z0-9]{1,10}$/)
        .refine(isSupportedUploadExtension, "Unsupported file type"),
    )
    .min(1)
    .max(30)
    .default(["pdf", "png", "jpg", "jpeg", "docx", "xlsx"]),
});

export type FileSettings = z.infer<typeof fileSettingsSchema>;

export const operationsSettingsSchema = z.object({
  loginRateLimitPerMin: z.coerce.number().int().min(1).default(10),
  emailLogRetentionDays: z.coerce.number().int().min(0).default(14),
  sessionTimeoutMinutes: z.coerce.number().int().min(0).default(30),
  passwordResetPerMin: z.coerce.number().int().min(1).default(1),
  breakGlassPerMin: z.coerce.number().int().min(1).default(10),
});

export type OperationsSettings = z.infer<typeof operationsSettingsSchema>;

export const EMAIL_TEMPLATE_SUBJECT_MAX_LENGTH = 200;
export const SSO_CLIENT_SECRET_MAX_LENGTH = 2048;
export const EMAIL_TEMPLATE_BODY_MAX_LENGTH = 20_000;

const templateSubject = (fallback: string) =>
  z
    .string()
    .max(
      EMAIL_TEMPLATE_SUBJECT_MAX_LENGTH,
      "Keep the subject to 200 characters or fewer",
    )
    .default(fallback);

const templateBody = (fallback: string) =>
  z
    .string()
    .max(
      EMAIL_TEMPLATE_BODY_MAX_LENGTH,
      "Keep the message to 20000 characters or fewer",
    )
    .default(fallback);

export const emailTemplateSchema = z.object({
  resetSubject: templateSubject("Password reset"),
  resetBody: templateBody(
    "A password reset was requested for your {{appName}} account.\n\nClick here to reset your password: {{resetUrl}}\n\nThis link expires in {{expiresIn}}.",
  ),
  // Placeholder templates for the communications phase; the mailer reads all
  // of them, so they ship with sensible defaults rather than being optional.
  inviteSubject: templateSubject("Welcome to {{appName}}"),
  inviteBody: templateBody("Welcome to {{appName}}, {{studentName}}."),
  reminderSubject: templateSubject("Reminder from {{appName}}"),
  reminderBody: templateBody("Hi {{studentName}}, this is a reminder."),
  classReminderSubject: templateSubject("Class reminder: {{className}}"),
  classReminderBody: templateBody(
    "Hi {{studentName}}, {{className}} starts at {{classTime}}. See you on the mats!",
  ),
  paymentReminderSubject: templateSubject("Payment reminder from {{appName}}"),
  paymentReminderBody: templateBody(
    "Hi {{studentName}}, your membership payment is due on {{dueDate}}.",
  ),
  birthdaySubject: templateSubject("Happy birthday from {{appName}}!"),
  birthdayBody: templateBody(
    "Happy birthday {{studentName}}! Have a great day.",
  ),
  bookingSubject: templateSubject("Booking confirmed — {{appName}}"),
  bookingBody: templateBody(
    "Hi {{studentName}},\n\nYour trial class is booked: {{className}} on {{classTime}}. We look forward to meeting you!\n\nIf you need to change or cancel, just reply to this email.\n\n— {{appName}}",
  ),
  bookingStaffSubject: templateSubject("New trial booking — {{appName}}"),
  bookingStaffBody: templateBody(
    "A new trial booking has come in:\n\nName: {{studentName}}\nBooking for: {{bookingFor}}\nContact: {{contact}}\nPreferred class: {{className}} on {{classTime}}\n\nOpen the Trials page to follow up.\n\n— {{appName}}",
  ),
  trialFollowUpSubject: templateSubject("How was your trial at {{appName}}?"),
  trialFollowUpBody: templateBody(
    "Hi {{studentName}},\n\nIt has been {{trialDays}} days since you started your trial with us. We would love to see you back on the mats — reply to this email or drop in for your next class!\n\n— {{appName}}",
  ),
  gradingInviteSubject: templateSubject(
    "Grading invitation — {{eventName}} — {{appName}}",
  ),
  gradingInviteBody: templateBody(
    "Hi {{studentName}},\n\n{{eventName}} for {{disciplineName}} is on {{eventDate}}. We would love to see you there — please let your instructor know if you can't make it.\n\n— {{appName}}",
  ),
  portalLinkSubject: templateSubject("Your {{appName}} member portal link"),
  portalLinkBody: templateBody(
    "Hi {{studentName}},\n\nHere is your personal member portal link — view your classes, attendance, progress, and balance any time:\n\n{{portalUrl}}\n\nThe link works for {{expiryDays}} days. Ask us for a new one any time.\n\n— {{appName}}",
  ),
  agreementReminderSubject: templateSubject(
    "Action needed: {{documentTitle}} — {{appName}}",
  ),
  agreementReminderBody: templateBody(
    "Hi {{studentName}},\n\nOur {{documentTitle}} still needs your signature. Please sign it in your member portal, or ask the front desk for a paper form.\n\n— {{appName}}",
  ),
  verificationReminderSubject: templateSubject(
    "Verification expiring: {{verificationName}} — {{appName}}",
  ),
  verificationReminderBody: templateBody(
    "Hi {{trainerName}},\n\nYour {{verificationName}} expires on {{expiryDate}}. Please renew it and give us the updated details.\n\n— {{appName}}",
  ),
  testSubject: templateSubject("{{appName}} — SMTP test"),
  testBody: templateBody("Your SMTP settings are working correctly."),
});

export type EmailTemplateSettings = z.infer<typeof emailTemplateSchema>;

const optionalHexColor = z
  .string()
  .trim()
  .default("")
  .refine((value) => value === "" || isValidHexColor(value), {
    message: "Enter a hex colour like #123456",
  });

export const appearanceSettingsSchema = z.object({
  primaryHex: optionalHexColor,
  secondaryHex: optionalHexColor,
  // Some older rows stored the key JSON-string-encoded (wrapped in literal
  // double quotes), which made the orphan sweep treat the real logo file as
  // unreferenced and delete it. Normalise on read.
  logoKey: z
    .string()
    .max(512)
    .default("")
    .transform((value) => value.replace(/^"+|"+$/g, "")),
  // Alternate logo for dark backgrounds (e.g. a white knockout badge).
  // Optional: when absent, the primary logo on its white plate is used
  // everywhere. Same quote-normalisation as logoKey.
  logoDarkKey: z
    .string()
    .max(512)
    .default("")
    .transform((value) => value.replace(/^"+|"+$/g, "")),
  // Which logo emails use. "primary" = primary logo on the white plate;
  // "dark" = dark logo on a dark plate (falls back to the primary pair when
  // no dark logo is uploaded).
  emailLogoVariant: z.enum(["primary", "dark"]).default("primary"),
  borderRadius: z.coerce.number().min(0).max(16).default(10),
  pageWidth: z.enum(["constrained", "wide", "full"]).default("constrained"),
  // White-label copy for the public booking page (Phase 11).
  bookingHeadline: z
    .string()
    .max(120, "Keep the headline under 120 characters")
    .default("Book a free trial class"),
  bookingDescription: z
    .string()
    .max(300, "Keep the description under 300 characters")
    .default("Try a class — no experience needed, all ages welcome."),
});

export type AppearanceSettings = z.infer<typeof appearanceSettingsSchema>;

export const storageSettingsSchema = z.object({
  provider: z.enum(["local", "s3", "azure"]).default("local"),
  s3Bucket: z.string().max(255).default(""),
  s3Region: z.string().max(64).default(""),
  s3AccessKeyId: z.string().max(255).default(""),
  s3SecretAccessKey: z.string().max(1024).default(""),
  azureConnectionString: z.string().max(4096).default(""),
  azureContainerName: z.string().max(255).default(""),
});

export type StorageSettings = z.infer<typeof storageSettingsSchema>;

export const cronSettingsSchema = z.object({
  internalSchedulerEnabled: z.boolean().default(true),
});

export type CronSettings = z.infer<typeof cronSettingsSchema>;

// Memberships & payments configuration. currency is an ISO 4217 code used
// for display formatting; money itself is stored as integer cents.
// suspendAfterOverdueDays = 0 disables check-in suspension entirely.
export const membershipsSettingsSchema = z.object({
  currency: z
    .string()
    .trim()
    .regex(CURRENCY_CODE_PATTERN, "Use a 3-letter ISO currency code")
    .default(DEFAULT_CURRENCY_CODE)
    .transform((value) => value.toUpperCase()),
  invoiceDueDays: z.coerce.number().int().min(0).max(90).default(14),
  suspendAfterOverdueDays: z.coerce.number().int().min(0).max(365).default(30),
  autoGenerateInvoices: z.boolean().default(true),
  // Tax/GST applied to new invoices (0 = no tax). Captured onto each invoice
  // at issue time so later rate changes never rewrite history.
  taxRatePercent: z.coerce.number().min(0).max(100).default(0),
  taxLabel: z.string().trim().max(20).default("Tax"),
  // Optional front-door gate: when on, QR check-in is refused while any
  // enabled agreement is unsigned or signed against an older version. Staff
  // attendance marking is never gated.
  blockCheckinOnOutstandingAgreements: z.boolean().default(false),
});

export type MembershipsSettings = z.infer<typeof membershipsSettingsSchema>;

// Reminder scheduling. Each type has its own toggle and trigger window.
// Payment reminders fire once per invoice when it enters the due-soon
// window, and once more when it has been overdue for the given days.
export const communicationsSettingsSchema = z.object({
  classRemindersEnabled: z.boolean().default(true),
  classReminderHoursBefore: z.coerce.number().int().min(1).max(48).default(24),
  paymentRemindersEnabled: z.boolean().default(true),
  paymentReminderDaysBeforeDue: z.coerce
    .number()
    .int()
    .min(0)
    .max(30)
    .default(3),
  paymentReminderOverdueDays: z.coerce.number().int().min(1).max(90).default(7),
  birthdayEmailsEnabled: z.boolean().default(true),
  // Trial follow-up: one email per open trial this many days after the class
  // the prospect booked (or after they joined the pipeline for walk-ins),
  // once the trial has not converted.
  trialFollowUpsEnabled: z.boolean().default(true),
  trialFollowUpDaysAfterJoin: z.coerce.number().int().min(1).max(60).default(3),
  // Booking confirmation: one email to the prospect the moment their public
  // /book submission creates a trial. Deduped per booking.
  bookingConfirmationsEnabled: z.boolean().default(true),
  // Agreement reminders: one email per student per outstanding document
  // version (unsigned or re-sign required). Deduped per document version.
  agreementRemindersEnabled: z.boolean().default(true),
  // Verification reminders: one email per trainer per expiring/expired
  // credential, repeated weekly until renewed. A trainer with no email falls
  // back to the staff recipients below.
  verificationRemindersEnabled: z.boolean().default(true),
  verificationReminderDaysBefore: z.coerce
    .number()
    .int()
    .min(1)
    .max(365)
    .default(60),
  verificationReminderRecipients: z
    .array(
      z
        .string()
        .trim()
        .max(EMAIL_MAX_LENGTH)
        .pipe(z.email("Enter a valid email address")),
    )
    .max(20, "Keep the recipient list to 20 addresses or fewer")
    .default([]),
  // New-booking alert: one email per listed staff recipient when a public
  // booking lands. Recipients start empty — alerts begin once at least one
  // address is entered.
  bookingStaffAlertsEnabled: z.boolean().default(true),
  bookingStaffAlertRecipients: z
    .array(
      z
        .string()
        .trim()
        .max(EMAIL_MAX_LENGTH)
        .pipe(z.email("Enter a valid email address")),
    )
    .max(20, "Keep the recipient list to 20 addresses or fewer")
    .default([]),
});

export type CommunicationsSettings = z.infer<
  typeof communicationsSettingsSchema
>;

// SSO provider configuration. Client secrets are never part of this schema —
// they live in their own AppSetting rows (sso.<provider>ClientSecret),
// encrypted at rest, surfaced to the UI only as "configured" booleans.
export const ssoSettingsSchema = z.object({
  entraIdEnabled: z.boolean().default(false),
  entraIdClientId: z.string().max(255).default(""),
  googleEnabled: z.boolean().default(false),
  googleClientId: z.string().max(255).default(""),
  oidcEnabled: z.boolean().default(false),
  oidcName: z.string().max(120).default(""),
  oidcIssuer: z.string().max(500).default(""),
  oidcClientId: z.string().max(255).default(""),
  // Role assigned to users created by just-in-time provisioning. Empty means
  // "not chosen" — provisioning fails closed until an admin picks one.
  autoProvisionRoleId: z.string().max(64).default(""),
  // When set, only email addresses at this domain may sign in via SSO.
  // Normalised (trim, no leading @, lowercase) so matching is consistent.
  allowedDomain: z
    .string()
    .max(253)
    .default("")
    .transform((value) => value.trim().replace(/^@/, "").toLowerCase()),
  // Hide the local email/password form on the login page. Anti-lock-out
  // applies: ignored while zero SSO providers are enabled, and a valid
  // break-glass token always restores the form (see lib/break-glass.ts).
  disableLocalAuth: z.boolean().default(false),
});

export type SsoSettings = z.infer<typeof ssoSettingsSchema>;
