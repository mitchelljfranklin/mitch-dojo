import { describe, expect, it } from "vitest";

import {
  buildPaymentReminderTokens,
  manualPaymentReminderDedupKey,
  resolveEmailRecipient,
} from "./payment-reminder";

describe("resolveEmailRecipient", () => {
  it("prefers the student email and falls back to the guardian", () => {
    expect(
      resolveEmailRecipient({ email: "a@b.c", guardianEmail: "g@b.c" }),
    ).toBe("a@b.c");
    expect(resolveEmailRecipient({ email: " ", guardianEmail: "g@b.c" })).toBe(
      "g@b.c",
    );
    expect(
      resolveEmailRecipient({ email: null, guardianEmail: null }),
    ).toBeNull();
  });
});

describe("manualPaymentReminderDedupKey", () => {
  it("uses a manual namespace separate from scheduler keys", () => {
    const key = manualPaymentReminderDedupKey(
      "inv_1",
      new Date(1_700_000_000_000),
    );
    expect(key).toBe("payment-manual:inv_1:1700000000000");
    expect(key.startsWith("payment-due:")).toBe(false);
    expect(key.startsWith("payment-overdue:")).toBe(false);
  });

  it("gives separate keys for separate sends", () => {
    expect(
      manualPaymentReminderDedupKey("inv_1", new Date(1_700_000_000_000)),
    ).not.toBe(
      manualPaymentReminderDedupKey("inv_1", new Date(1_700_000_000_001)),
    );
  });
});

describe("buildPaymentReminderTokens", () => {
  it("builds the payment reminder template tokens", () => {
    const tokens = buildPaymentReminderTokens({
      studentName: "Noah Nguyen",
      invoiceNumber: 9038,
      dueDate: new Date(Date.UTC(2026, 11, 15)),
      appName: "Sakura MA",
      locale: "en",
    });
    expect(tokens.studentName).toBe("Noah Nguyen");
    expect(tokens.invoiceNumber).toBe("9038");
    expect(tokens.appName).toBe("Sakura MA");
    expect(tokens.dueDate.length).toBeGreaterThan(0);
  });
});
