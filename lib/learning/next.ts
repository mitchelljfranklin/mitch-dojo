const LEARNER_NEXT_PREFIXES = ["/learn", "/portal"] as const;

const BLOCKED_LEARNER_NEXT_PATHS = ["/learn/login", "/portal/sign-in"] as const;

function isBlockedLearnerNext(pathname: string): boolean {
  return BLOCKED_LEARNER_NEXT_PATHS.some(
    (blocked) => pathname === blocked || pathname.startsWith(`${blocked}/`),
  );
}

// Accepts only same-origin learner destinations and excludes the sign-in
// screens themselves so a redirect can never point back at the login page.
export function parseLearnerNext(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const next = value.trim();
  if (!next || next.startsWith("//")) return null;
  if (!LEARNER_NEXT_PREFIXES.some((prefix) => next.startsWith(prefix))) {
    return null;
  }
  const [pathname = ""] = next.split(/[?#]/);
  if (isBlockedLearnerNext(pathname)) return null;
  return next;
}
