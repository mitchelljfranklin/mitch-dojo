import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { getClientIp } from "@/lib/client-ip";
import { env } from "@/lib/env";
import { getLearnerSession } from "@/lib/learner-auth";
import { rateLimit } from "@/lib/rate-limit";
import { resolvePortalToken } from "@/lib/db/portal";
import {
  PORTAL_TOKEN_COOKIE,
  PORTAL_TOKEN_COOKIE_MAX_AGE_SECONDS,
  portalCookieSecure,
} from "@/lib/portal-cookie";

// Exchanges the emailed raw token for an httpOnly cookie, then redirects to
// the portal. Route handler (not a page) so it can set the cookie.
// Redirects use RELATIVE Location headers — deriving absolute URLs from
// request.url can hand the browser an address it refuses (ERR_ADDRESS_INVALID).
export const dynamic = "force-dynamic";

const WELCOME_EXCHANGES_PER_MIN = 10;

function redirectTo(location: string): NextResponse {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: location },
  });
}

export async function GET(request: NextRequest) {
  const clientIp = getClientIp(request.headers);
  if (!rateLimit("portal-welcome", clientIp, WELCOME_EXCHANGES_PER_MIN)) {
    return redirectTo("/portal?error=rate");
  }

  const learnerSession = await getLearnerSession();
  if (learnerSession) {
    const response = redirectTo("/portal");
    response.cookies.delete(PORTAL_TOKEN_COOKIE);
    return response;
  }

  const rawToken = request.nextUrl.searchParams.get("token") ?? "";
  const access = await resolvePortalToken(rawToken);
  if (!access) {
    return redirectTo("/portal?error=invalid");
  }

  const response = redirectTo("/portal");
  response.cookies.set(PORTAL_TOKEN_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: portalCookieSecure(env.APP_URL),
    maxAge: PORTAL_TOKEN_COOKIE_MAX_AGE_SECONDS,
    path: "/",
  });
  return response;
}
