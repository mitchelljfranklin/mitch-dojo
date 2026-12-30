import { describe, expect, it } from "vitest";

import {
  EMAIL_LOG_TYPES,
  EMAIL_TEMPLATE_LOG_TYPES,
  emailLogNonRetryableReason,
  isRetryableEmailLogEntry,
  isRetryableEmailLogStatus,
  RETRYABLE_EMAIL_LOG_TYPES,
  SYSTEM_EMAIL_LOG_TYPES,
} from "./email-log";

describe("EMAIL_LOG_TYPES", () => {
  it("catalogues every logged email type without duplicates", () => {
    expect(new Set(EMAIL_LOG_TYPES).size).toBe(EMAIL_LOG_TYPES.length);
    expect(new Set(EMAIL_LOG_TYPES)).toEqual(
      new Set([
        ...Object.values(EMAIL_TEMPLATE_LOG_TYPES),
        ...SYSTEM_EMAIL_LOG_TYPES,
      ]),
    );
  });
});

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

describe("email log retryability", () => {
  const now = new Date("2026-12-30T12:00:00.000Z");

  it("treats FAILED and stale SENDING rows as retryable", () => {
    expect(
      isRetryableEmailLogStatus(
        { status: "FAILED", sentAt: new Date("2026-12-30T11:59:00.000Z") },
        now,
      ),
    ).toBe(true);
    expect(
      isRetryableEmailLogStatus(
        { status: "SENDING", sentAt: new Date("2026-12-30T11:50:00.000Z") },
        now,
      ),
    ).toBe(true);
    expect(
      isRetryableEmailLogStatus(
        { status: "SENDING", sentAt: new Date("2026-12-30T11:59:30.000Z") },
        now,
      ),
    ).toBe(false);
    expect(
      isRetryableEmailLogStatus(
        { status: "SENT", sentAt: new Date("2026-12-30T11:00:00.000Z") },
        now,
      ),
    ).toBe(false);
  });

  it("still enforces the retryable template type list", () => {
    const staleSending = {
      status: "SENDING",
      sentAt: new Date("2026-12-30T11:50:00.000Z"),
    };
    expect(
      isRetryableEmailLogEntry({ ...staleSending, type: "CLASSREMINDER" }, now),
    ).toBe(true);
    expect(
      isRetryableEmailLogEntry({ ...staleSending, type: "RESET" }, now),
    ).toBe(false);
  });
});
