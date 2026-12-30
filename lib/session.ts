export const SESSION_NEVER_EXPIRES_SECONDS = 10 * 365 * 24 * 60 * 60;

export function sessionMaxAgeSeconds(sessionTimeoutMinutes: number): number {
  if (!Number.isFinite(sessionTimeoutMinutes) || sessionTimeoutMinutes <= 0) {
    return SESSION_NEVER_EXPIRES_SECONDS;
  }
  return Math.max(60, Math.floor(sessionTimeoutMinutes * 60));
}

export function sessionDeadlineMs(input: {
  lastActivityMs: number;
  lastRefreshMs: number | null;
  nowMs: number;
  timeoutMs: number;
}): number {
  const refreshMs = input.lastRefreshMs ?? input.nowMs;
  return Math.min(
    input.lastActivityMs + input.timeoutMs,
    refreshMs + input.timeoutMs,
  );
}

export function isCurrentSessionVersion(
  tokenVersion: unknown,
  accountVersion: number,
): boolean {
  return typeof tokenVersion === "number" && tokenVersion === accountVersion;
}

export type SessionRefreshOutcome = "refreshed" | "expired" | "error";

export function classifySessionRefreshResponse(
  ok: boolean,
  body: unknown,
): SessionRefreshOutcome {
  if (!ok) return "error";
  if (body !== null && typeof body === "object" && !Array.isArray(body)) {
    return "refreshed";
  }
  return "expired";
}
