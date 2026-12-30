export const PORTAL_TOKEN_COOKIE = "portal_token";
export const PORTAL_TOKEN_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export function portalCookieSecure(appUrl: string): boolean {
  return appUrl.trim().startsWith("https://");
}
