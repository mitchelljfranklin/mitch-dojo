import { describe, expect, it } from "vitest";

import {
  emailLogNonRetryableReason,
  RETRYABLE_EMAIL_LOG_TYPES,
} from "./email-log";

describe("emailLogNonRetryableReason", () => {
  it("returns null for retryable types", () => {
    for (const type of RETRYABLE_EMAIL_LOG_TYPES) {
      expect(emailLogNonRetryableReason(type)).toBeNull();
    }
  });

  it("explains reset and booking failures specifically", () => {
    expect(emailLogNonRetryableReason("RESET")).toBe("reset");
    expect(emailLogNonRetryableReason("BOOKING")).toBe("booking");
  });

  it("falls back to unsupported for other types", () => {
    expect(emailLogNonRetryableReason("CAMPAIGN")).toBe("unsupported");
    expect(emailLogNonRetryableReason("INVITE")).toBe("unsupported");
    expect(emailLogNonRetryableReason("BOOKINGSTAFF")).toBe("unsupported");
  });
});
