import { describe, expect, it } from "vitest";

import { timingSafeEqualString } from "./timing-safe";

describe("timingSafeEqualString", () => {
  it("matches equal secrets", () => {
    expect(
      timingSafeEqualString("cron-secret-value", "cron-secret-value"),
    ).toBe(true);
    expect(timingSafeEqualString("pässwörd", "pässwörd")).toBe(true);
  });

  it("rejects different values of the same or different lengths", () => {
    expect(timingSafeEqualString("secret-one", "secret-two")).toBe(false);
    expect(timingSafeEqualString("short", "a much longer secret")).toBe(false);
  });

  it("rejects missing and empty values", () => {
    expect(timingSafeEqualString(null, "secret")).toBe(false);
    expect(timingSafeEqualString(undefined, "secret")).toBe(false);
    expect(timingSafeEqualString("secret", null)).toBe(false);
    expect(timingSafeEqualString("secret", undefined)).toBe(false);
    expect(timingSafeEqualString("", "")).toBe(false);
  });
});
