import { describe, expect, it } from "vitest";

import { verificationExpiryDayOffset } from "./verification-dates";

describe("verificationExpiryDayOffset", () => {
  const now = new Date(2026, 11, 27, 15, 30);

  it("reports days until expiry and days since expiry", () => {
    expect(
      verificationExpiryDayOffset(new Date(Date.UTC(2026, 11, 29)), now),
    ).toBe(2);
    expect(
      verificationExpiryDayOffset(new Date(Date.UTC(2026, 11, 27)), now),
    ).toBe(0);
    expect(
      verificationExpiryDayOffset(new Date(Date.UTC(2026, 11, 15)), now),
    ).toBe(-12);
  });
});
