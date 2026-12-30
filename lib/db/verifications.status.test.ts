import { describe, expect, it } from "vitest";

import { verificationStatus } from "./verifications";

function withTimezone(timezone: string, run: () => void) {
  const previous = process.env.TZ;
  process.env.TZ = timezone;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

describe("verificationStatus date-only expiry", () => {
  it.each(["America/New_York", "Asia/Tokyo"])(
    "stays valid through the expiry local day in %s",
    (timezone) => {
      withTimezone(timezone, () => {
        const expiry = new Date(Date.UTC(2026, 11, 31));
        const endOfExpiryDay = new Date(2026, 11, 31, 22, 0);
        expect(verificationStatus(expiry, endOfExpiryDay, 60)).toBe("EXPIRING");

        const startOfNextDay = new Date(2027, 0, 1, 0, 30);
        expect(verificationStatus(expiry, startOfNextDay, 60)).toBe("EXPIRED");
      });
    },
  );

  it("measures the reminder window in local calendar days", () => {
    withTimezone("America/New_York", () => {
      const now = new Date(2026, 11, 27, 22, 0);
      const inSixtyDays = new Date(Date.UTC(2027, 1, 25));
      const inSixtyOneDays = new Date(Date.UTC(2027, 1, 26));
      expect(verificationStatus(inSixtyDays, now, 60)).toBe("EXPIRING");
      expect(verificationStatus(inSixtyOneDays, now, 60)).toBe("VALID");
    });
  });
});
