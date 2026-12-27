// Shared server/client-safe helpers for the portal's last-viewed child cookie.
// Kept outside "use client" modules so server components can import the cookie
// name and resolve the active child without a client-reference proxy.

export const PORTAL_CHILD_COOKIE = "portal_child";
export const PORTAL_CHILD_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

// Query string (?child=) always wins; otherwise a valid remembered cookie is
// used; otherwise the household's first child. Unknown ids are ignored so a
// stale cookie or crafted URL cannot select another family's student.
export function resolvePortalChildId(
  children: readonly { id: string }[],
  requestedChildId: string | null | undefined,
): string | null {
  const fallback = children[0]?.id ?? null;
  if (!fallback) return null;
  if (
    requestedChildId &&
    children.some((child) => child.id === requestedChildId)
  ) {
    return requestedChildId;
  }
  return fallback;
}

export function buildPortalChildCookie(childId: string): string {
  return `${PORTAL_CHILD_COOKIE}=${encodeURIComponent(childId)}; path=/portal; max-age=${PORTAL_CHILD_COOKIE_MAX_AGE_SECONDS}; samesite=lax`;
}
