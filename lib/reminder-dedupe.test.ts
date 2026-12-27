import { describe, expect, it } from "vitest";

import {
  CRON_REMINDER_MAX_ATTEMPTS,
  shouldAttemptReminder,
} from "./reminder-dedupe";

describe("shouldAttemptReminder", () => {
  it("suppresses any key that already has a SENT row", () => {
    expect(shouldAttemptReminder({ sent: true, attempts: 1 }, "manual")).toBe(
      false,
    );
    expect(shouldAttemptReminder({ sent: true, attempts: 1 }, "cron")).toBe(
      false,
    );
  });

  it("lets manual retries retry failed attempts", () => {
    expect(shouldAttemptReminder(undefined, "manual")).toBe(true);
    expect(shouldAttemptReminder({ sent: false, attempts: 9 }, "manual")).toBe(
      true,
    );
  });

  it("bounds cron retries after failed attempts", () => {
    expect(shouldAttemptReminder(undefined, "cron")).toBe(true);
    expect(
      shouldAttemptReminder(
        { sent: false, attempts: CRON_REMINDER_MAX_ATTEMPTS - 1 },
        "cron",
      ),
    ).toBe(true);
    expect(
      shouldAttemptReminder(
        { sent: false, attempts: CRON_REMINDER_MAX_ATTEMPTS },
        "cron",
      ),
    ).toBe(false);
  });
});
