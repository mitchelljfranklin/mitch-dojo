import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { expiryFromNow, generateAccessToken, hashToken } from "./tokens";

describe("access tokens", () => {
  it("generates unique base64url tokens with 256 bits of entropy", () => {
    const tokens = new Set(
      Array.from({ length: 100 }, () => generateAccessToken()),
    );
    expect(tokens.size).toBe(100);
    for (const token of tokens) {
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });

  it("hashes tokens deterministically with SHA-256", () => {
    expect(hashToken("token")).toBe(
      createHash("sha256").update("token").digest("hex"),
    );
    expect(hashToken("token")).toBe(hashToken("token"));
    expect(hashToken("token")).not.toBe(hashToken("other-token"));
  });
});

describe("expiryFromNow", () => {
  it("defaults to 30 days without mutating the supplied date", () => {
    const now = new Date("2026-12-01T12:00:00.000Z");
    const original = now.getTime();
    const defaultExpiry = expiryFromNow(undefined, now);
    const explicitExpiry = expiryFromNow(30, now);
    const expected = new Date(now);
    expected.setDate(expected.getDate() + 30);

    expect(defaultExpiry.getTime()).toBe(expected.getTime());
    expect(explicitExpiry.getTime()).toBe(expected.getTime());
    expect(defaultExpiry).not.toBe(now);
    expect(now.getTime()).toBe(original);
  });

  it("supports custom day windows including zero", () => {
    const now = new Date("2026-12-01T12:00:00.000Z");
    const sevenDays = expiryFromNow(7, now);
    const expected = new Date(now);
    expected.setDate(expected.getDate() + 7);
    expect(sevenDays.getTime()).toBe(expected.getTime());
    expect(expiryFromNow(0, now).getTime()).toBe(now.getTime());
  });
});
