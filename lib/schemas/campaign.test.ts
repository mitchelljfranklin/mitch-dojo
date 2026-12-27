import { describe, expect, it } from "vitest";

import { campaignIntentSchema, campaignSchema } from "./campaign";

describe("campaignSchema", () => {
  it("accepts a valid campaign and nulls an empty audience ref", () => {
    const parsed = campaignSchema.parse({
      subject: "Dojo closed",
      body: "See you next week.",
      audienceType: "ALL",
      audienceRefId: "",
    });
    expect(parsed.audienceRefId).toBeNull();
  });

  it("rejects unknown audience types", () => {
    expect(
      campaignSchema.safeParse({
        subject: "Hi",
        body: "Body",
        audienceType: "EVERYONE",
      }).success,
    ).toBe(false);
  });
});

describe("campaignIntentSchema", () => {
  it("accepts only QUEUE and DRAFT", () => {
    expect(campaignIntentSchema.parse("QUEUE")).toBe("QUEUE");
    expect(campaignIntentSchema.parse("DRAFT")).toBe("DRAFT");
    expect(campaignIntentSchema.safeParse("BOGUS").success).toBe(false);
  });
});
