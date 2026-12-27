import { describe, expect, it } from "vitest";

import { evaluateCampaignRecipients } from "./campaign-progress";

const recipients = [
  { studentId: "s1", email: "a@example.test" },
  { studentId: "s2", email: "b@example.test" },
];

const now = new Date("2026-12-27T12:00:00.000Z");

describe("evaluateCampaignRecipients", () => {
  it("treats SENT as terminal", () => {
    const progress = evaluateCampaignRecipients({
      campaignId: "c1",
      recipients,
      now,
      logs: [
        {
          assessmentId: "campaign:c1:a@example.test",
          status: "SENT",
          sentAt: now,
        },
      ],
    });
    expect(progress.byEmail.get("a@example.test")?.terminal).toBe(true);
    expect(progress.byEmail.get("b@example.test")?.retryable).toBe(true);
    expect(progress.done).toBe(false);
    expect(progress.sentCount).toBe(1);
  });

  it("retries FAILED attempts until the cap is exhausted", () => {
    const logs = [
      {
        assessmentId: "campaign:c1:a@example.test",
        status: "FAILED",
        sentAt: now,
      },
    ];
    const retryable = evaluateCampaignRecipients({
      campaignId: "c1",
      recipients: [recipients[0]],
      logs,
      now,
      maxAttempts: 3,
    });
    expect(retryable.byEmail.get("a@example.test")?.retryable).toBe(true);
    expect(retryable.done).toBe(false);

    const exhausted = evaluateCampaignRecipients({
      campaignId: "c1",
      recipients: [recipients[0]],
      logs: [
        ...logs,
        {
          assessmentId: "campaign:c1:a@example.test",
          status: "FAILED",
          sentAt: now,
        },
        {
          assessmentId: "campaign:c1:a@example.test",
          status: "FAILED",
          sentAt: now,
        },
      ],
      now,
      maxAttempts: 3,
    });
    expect(exhausted.byEmail.get("a@example.test")?.terminal).toBe(true);
    expect(exhausted.done).toBe(true);
    expect(exhausted.failedCount).toBe(1);
  });

  it("treats a fresh SENDING claim as in flight and a stale one as retryable", () => {
    const fresh = evaluateCampaignRecipients({
      campaignId: "c1",
      recipients: [recipients[0]],
      logs: [
        {
          assessmentId: "campaign:c1:a@example.test",
          status: "SENDING",
          sentAt: new Date(now.getTime() - 60_000),
        },
      ],
      now,
    });
    expect(fresh.inFlightCount).toBe(1);
    expect(fresh.done).toBe(false);

    const stale = evaluateCampaignRecipients({
      campaignId: "c1",
      recipients: [recipients[0]],
      logs: [
        {
          assessmentId: "campaign:c1:a@example.test",
          status: "SENDING",
          sentAt: new Date(now.getTime() - 30 * 60_000),
        },
      ],
      now,
    });
    expect(stale.inFlightCount).toBe(0);
    expect(stale.byEmail.get("a@example.test")?.retryable).toBe(true);
    expect(stale.byEmail.get("a@example.test")?.failedAttempts).toBe(1);
  });
});
