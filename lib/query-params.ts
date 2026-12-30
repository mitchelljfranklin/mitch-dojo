// Parsing for values that arrive through the URL. List filters are ordinary
// links, so every one of these can be hand-edited, stale from an older build,
// or simply mistyped. None of them may reach Prisma unvalidated: a NaN skip or
// an Invalid Date surfaces as a 500 on a page the user can only escape by
// editing the address bar.

import { isValidIsoDateString } from "@/lib/utils";

const DEFAULT_MAX_PAGE_SIZE = 100;

export type RawSearchParams = Record<string, string | string[] | undefined>;

// Next.js can supply repeated query parameters as string[]; page code that
// expects a single string must normalise first or Array methods crash.
export function firstQueryParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export function normalizeSearchParams(
  params: RawSearchParams,
): Record<string, string | undefined> {
  const entries: [string, string][] = [];
  for (const [key, value] of Object.entries(params)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) entries.push([key, first]);
  }
  return Object.fromEntries(entries);
}

function singleQueryParam(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function parseIdParam(
  value: string | string[] | undefined,
): string | undefined {
  const trimmed = singleQueryParam(value)?.trim();
  if (!trimmed || trimmed.length > 64) return undefined;
  return /^[A-Za-z0-9_-]+$/.test(trimmed) ? trimmed : undefined;
}

export function parsePageParam(
  value: string | number | string[] | undefined,
  fallback = 1,
): number {
  const single = Array.isArray(value) ? value[0] : value;
  const parsed =
    typeof single === "number" ? single : Number.parseInt(single ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function parsePageSizeParam(
  value: string | number | string[] | undefined,
  fallback: number,
  max = DEFAULT_MAX_PAGE_SIZE,
): number {
  const single = Array.isArray(value) ? value[0] : value;
  const parsed =
    typeof single === "number" ? single : Number.parseInt(single ?? "", 10);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}

export function getTotalPages(totalCount: number, pageSize: number): number {
  return Math.max(1, Math.ceil(totalCount / pageSize));
}

export function clampPage(page: number, totalPages: number): number {
  return Math.min(Math.max(1, page), Math.max(1, totalPages));
}

export function buildPageHref(
  pathname: string,
  query: Record<string, string | undefined>,
  page: number,
  pageParam = "page",
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || key === pageParam) continue;
    params.set(key, value);
  }
  if (page > 1) params.set(pageParam, String(page));
  const queryString = params.toString();
  return queryString ? `${pathname}?${queryString}` : pathname;
}

// A "YYYY-MM-DD" filter is a LOCAL calendar date — the browser date input
// means the user's day, and parsing it as UTC midnight moves the boundary for
// anyone ahead of UTC. Returns null for anything that is not a real date, so
// impossible values like 2026-02-31 are dropped rather than normalised.
export function parseDateParam(
  value: string | string[] | undefined,
  endOfDay = false,
): Date | null {
  const trimmed = singleQueryParam(value)?.trim() ?? "";
  if (!isValidIsoDateString(trimmed)) return null;

  const [yearPart, monthPart, dayPart] = trimmed.split("-");
  const year = Number(yearPart);
  const month = Number(monthPart) - 1;
  const day = Number(dayPart);

  return endOfDay
    ? new Date(year, month, day, 23, 59, 59, 999)
    : new Date(year, month, day, 0, 0, 0, 0);
}
