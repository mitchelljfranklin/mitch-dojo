const LEARNER_NEXT_PREFIXES = ["/learn", "/portal"] as const;

const BLOCKED_LEARNER_NEXT_PATHS = ["/learn/login", "/portal/sign-in"] as const;

function isBlockedLearnerNext(pathname: string): boolean {
  return BLOCKED_LEARNER_NEXT_PATHS.some(
    (blocked) => pathname === blocked || pathname.startsWith(`${blocked}/`),
  );
}

function hasUnsafePathSegments(pathname: string): boolean {
  return pathname
    .split("/")
    .some((segment) => segment === "." || segment === "..");
}

const UNSAFE_CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

// Accepts only same-origin learner destinations and excludes the sign-in
// screens themselves so a redirect can never point back at the login page.
export function parseLearnerNext(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const next = value.trim();
  if (!next.startsWith("/") || next.startsWith("//")) return null;
  if (UNSAFE_CONTROL_CHARS.test(next)) return null;

  const rawPath = next.split(/[?#]/)[0] ?? "";
  if (
    rawPath.includes("\\") ||
    rawPath.includes("//") ||
    hasUnsafePathSegments(rawPath)
  ) {
    return null;
  }

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (
    UNSAFE_CONTROL_CHARS.test(decodedPath) ||
    decodedPath.includes("\\") ||
    decodedPath.includes("//") ||
    hasUnsafePathSegments(decodedPath)
  ) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(next, "https://learner.invalid");
  } catch {
    return null;
  }
  if (parsed.origin !== "https://learner.invalid") return null;

  const pathname = parsed.pathname;
  if (
    !LEARNER_NEXT_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return null;
  }
  if (isBlockedLearnerNext(pathname) || isBlockedLearnerNext(decodedPath)) {
    return null;
  }
  return next;
}
