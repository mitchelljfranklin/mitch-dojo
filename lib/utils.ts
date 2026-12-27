import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function getField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Shared calendar-day validator for YYYY-MM-DD inputs. Rejects rollovers
// like 2026-02-31 that JavaScript's Date parser silently normalises - used
// by every form that stores a date-only field as a UTC-midnight instant.
export function isValidIsoDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const asUtc = new Date(Date.UTC(year, month - 1, day));
  return (
    asUtc.getUTCFullYear() === year &&
    asUtc.getUTCMonth() === month - 1 &&
    asUtc.getUTCDate() === day
  );
}

export function formatPercent(ratio: number, fractionDigits = 0): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  return `${(clamped * 100).toFixed(fractionDigits)}%`;
}

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

// For true calendar-day values (due dates, expiry dates, renewal dates),
// which are stored as UTC-midnight instants. Rendering them through the
// runtime-local formatter shifted them a day for anyone west of UTC.
const utcDateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(
  value: Date | string | number,
  locale?: string,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!locale) return dateFormatter.format(date);
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateUtc(
  value: Date | string | number,
  locale?: string,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!locale) return utcDateFormatter.format(date);
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

// Booking emails: the schedule part of a class (calendar day + start time),
// with no course name — the template already prints {{className}} separately.
export function formatClassTime(
  isoDate: string | null,
  startTime: string | null,
  connector = "at",
  locale?: string,
): string | null {
  if (!isoDate) return null;
  const day = formatDateUtc(`${isoDate}T00:00:00.000Z`, locale);
  return startTime ? `${day} ${connector} ${startTime}` : day;
}

// Money is stored as integer cents; currency is an ISO 4217 code from
// Settings → Memberships. Invalid codes fall back to plain formatting rather
// than throwing in the render path.
export function formatMoney(
  cents: number,
  currency = "USD",
  locale?: string,
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

export function formatResponseValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value.length > 0 ? value : "—";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}

// Neutralise spreadsheet formula injection before CSV quoting: a cell that
// starts with =, +, -, @, tab or CR (or has whitespace/newlines before a
// formula character) would otherwise be evaluated by Excel / Sheets when the
// export is opened. Prefixing an apostrophe makes it text.
export function csvEscape(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\t\r]/.test(text) || /^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/**
 * Tailwind text-colour class for a 0–1 compliance score using the RAG palette.
 * RAG tokens are reserved for score/compliance indicators (not UI chrome).
 */
export type RagThresholds = { green: number; amber: number };

export const ScoreThresholds: RagThresholds = {
  green: 0.85,
  amber: 0.6,
};

type RagTone = "green" | "amber" | "red";

function ragTone(
  score: number | null | undefined,
  thresholds: RagThresholds = ScoreThresholds,
): RagTone | null {
  if (typeof score !== "number" || !Number.isFinite(score)) return null;
  if (score >= thresholds.green) return "green";
  if (score >= thresholds.amber) return "amber";
  return "red";
}

export function ragTextClass(
  score: number | null | undefined,
  thresholds: RagThresholds = ScoreThresholds,
): string {
  const tone = ragTone(score, thresholds);
  if (!tone) return "text-muted-foreground";
  return `text-[var(--rag-${tone}-text)]`;
}

// Tinted pill: light `bg-x/10` fill plus the AA-safe `-text` foreground.
export function ragTintClass(
  score: number | null | undefined,
  thresholds: RagThresholds = ScoreThresholds,
): string {
  const tone = ragTone(score, thresholds);
  if (!tone) return "bg-muted text-muted-foreground";
  return `bg-[var(--rag-${tone})]/10 text-[var(--rag-${tone}-text)]`;
}

// Solid fill for a progress bar track segment.
export function ragProgressClass(
  score: number | null | undefined,
  thresholds: RagThresholds = ScoreThresholds,
): string {
  const tone = ragTone(score, thresholds);
  if (!tone) return "bg-muted";
  return `bg-[var(--rag-${tone})]`;
}

// Small status/severity dot or indicator fill.
export function ragIndicatorClass(
  score: number | null | undefined,
  thresholds: RagThresholds = ScoreThresholds,
): string {
  return ragProgressClass(score, thresholds);
}

export type AttendanceToneStatus = "PRESENT" | "LATE" | "EXCUSED" | "ABSENT";

// Semantic status pill classes shared by the attendance roster controls and
// session summary badges (border + tinted surface + AA-safe -text token).
export function attendanceStatusTintClass(
  status: AttendanceToneStatus,
): string {
  switch (status) {
    case "PRESENT":
      return "border-success/30 bg-success/10 text-success-text";
    case "LATE":
      return "border-warning/30 bg-warning/10 text-warning-text";
    case "EXCUSED":
      return "border-border bg-muted text-muted-foreground";
    case "ABSENT":
      return "border-destructive/30 bg-destructive/10 text-destructive-text";
  }
}

export type TrialStageTone =
  "NEW" | "CONTACTED" | "FIRST_CLASS" | "CONVERTED" | "LOST";

// Trial pipeline tones follow the semantic workflow vocabulary (never RAG).
export function trialStageTintClass(stage: TrialStageTone): string {
  switch (stage) {
    case "NEW":
    case "CONTACTED":
      return "bg-[var(--info)]/10 text-info-text";
    case "FIRST_CLASS":
      return "bg-primary/10 text-primary-text";
    case "CONVERTED":
      return "bg-success/10 text-success-text";
    case "LOST":
      return "bg-muted text-muted-foreground";
  }
}

export type IncidentSeverity = "MINOR" | "MODERATE" | "SERIOUS";

// Incident severity is RAG data (higher is worse): serious red, moderate amber,
// minor green. The base RAG tokens fill the badge tint; the -text tokens keep
// the label legible.
export function incidentSeverityTintClass(severity: IncidentSeverity): string {
  const score =
    severity === "SERIOUS" ? 0.3 : severity === "MODERATE" ? 0.7 : 0.95;
  return ragTintClass(score);
}
