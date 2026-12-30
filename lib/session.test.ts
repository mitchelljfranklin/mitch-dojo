import { decode, encode } from "@auth/core/jwt";
import { describe, expect, it } from "vitest";

import {
  SESSION_NEVER_EXPIRES_SECONDS,
  classifySessionRefreshResponse,
  isCurrentSessionVersion,
  sessionDeadlineMs,
  sessionMaxAgeSeconds,
} from "./session";

describe("sessionMaxAgeSeconds", () => {
  it("converts configured timeout minutes to seconds", () => {
    expect(sessionMaxAgeSeconds(5)).toBe(300);
    expect(sessionMaxAgeSeconds(30)).toBe(1800);
    expect(sessionMaxAgeSeconds(1440)).toBe(86_400);
  });

  it("treats zero, negative, and non-finite timeouts as never-expiring", () => {
    expect(sessionMaxAgeSeconds(0)).toBe(SESSION_NEVER_EXPIRES_SECONDS);
    expect(sessionMaxAgeSeconds(-5)).toBe(SESSION_NEVER_EXPIRES_SECONDS);
    expect(sessionMaxAgeSeconds(Number.NaN)).toBe(
      SESSION_NEVER_EXPIRES_SECONDS,
    );
  });

  it("keeps positive timeouts at one minute or more", () => {
    expect(sessionMaxAgeSeconds(0.1)).toBe(60);
  });
});

describe("classifySessionRefreshResponse", () => {
  it("treats an object session payload as refreshed", () => {
    expect(classifySessionRefreshResponse(true, { user: {} })).toBe(
      "refreshed",
    );
  });

  it("treats a 200 null/non-object session body as expired", () => {
    expect(classifySessionRefreshResponse(true, null)).toBe("expired");
    expect(classifySessionRefreshResponse(true, undefined)).toBe("expired");
    expect(classifySessionRefreshResponse(true, "expired")).toBe("expired");
  });

  it("treats non-OK responses as errors", () => {
    expect(classifySessionRefreshResponse(false, null)).toBe("error");
    expect(classifySessionRefreshResponse(false, { error: "x" })).toBe("error");
  });
});

describe("isCurrentSessionVersion", () => {
  it("accepts matching numeric versions only", () => {
    expect(isCurrentSessionVersion(0, 0)).toBe(true);
    expect(isCurrentSessionVersion(3, 3)).toBe(true);
    expect(isCurrentSessionVersion(2, 3)).toBe(false);
    expect(isCurrentSessionVersion(undefined, 0)).toBe(false);
    expect(isCurrentSessionVersion("0", 0)).toBe(false);
    expect(isCurrentSessionVersion(null, 0)).toBe(false);
  });
});

describe("sessionDeadlineMs", () => {
  it("uses the idle deadline when the server expiry refreshed at or after activity", () => {
    expect(
      sessionDeadlineMs({
        lastActivityMs: 1_000,
        lastRefreshMs: 1_500,
        nowMs: 2_000,
        timeoutMs: 60_000,
      }),
    ).toBe(61_000);
  });

  it("falls back to the server expiry when activity has not been refreshed yet", () => {
    expect(
      sessionDeadlineMs({
        lastActivityMs: 5_000,
        lastRefreshMs: 1_000,
        nowMs: 6_000,
        timeoutMs: 60_000,
      }),
    ).toBe(61_000);
  });

  it("uses the activity deadline when no refresh has succeeded yet", () => {
    expect(
      sessionDeadlineMs({
        lastActivityMs: 1_000,
        lastRefreshMs: null,
        nowMs: 2_000,
        timeoutMs: 60_000,
      }),
    ).toBe(61_000);
  });
});

describe("Auth.js JWT expiry", () => {
  it("writes the resolved timeout into the token's exp claim", async () => {
    const secret = "test-only-session-secret-00000000000000000000";
    const salt = "authjs.session-token";
    const maxAge = sessionMaxAgeSeconds(5);

    const token = await encode({
      token: { sub: "staff-user" },
      secret,
      maxAge,
      salt,
    });
    const decoded = await decode({ token, secret, salt });

    expect(decoded?.exp).toBeTypeOf("number");
    expect(decoded?.iat).toBeTypeOf("number");
    expect((decoded?.exp as number) - (decoded?.iat as number)).toBe(maxAge);
  });
});
