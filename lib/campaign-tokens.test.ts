import { describe, expect, it } from "vitest";

import {
  renderCampaignTokensForEmail,
  replaceCampaignTokens,
} from "./campaign-tokens";

const TOKENS = {
  studentName: "Noah Nguyen",
  appName: "Sakura Martial Arts",
  locationName: "Northside Dojo",
};

describe("replaceCampaignTokens", () => {
  it("substitutes known tokens and preserves unknown ones", () => {
    expect(
      replaceCampaignTokens(
        "Hi {{studentName}}, {{unknown}} at {{locationName}} — {{appName}}",
        TOKENS,
      ),
    ).toBe(
      "Hi Noah Nguyen, {{unknown}} at Northside Dojo — Sakura Martial Arts",
    );
  });
});

describe("renderCampaignTokensForEmail", () => {
  it("substitutes real tokens for each recipient", () => {
    expect(
      renderCampaignTokensForEmail(
        "Hi {{studentName}}, {{appName}} at {{locationName}}",
        TOKENS,
      ),
    ).toBe("Hi Noah Nguyen, Sakura Martial Arts at Northside Dojo");
  });

  it("escapes html in token values and leaves unknown tokens untouched", () => {
    expect(
      renderCampaignTokensForEmail("Hi {{studentName}} {{unknown}}", {
        ...TOKENS,
        studentName: "<b>Ava & Co</b>",
      }),
    ).toBe("Hi &lt;b&gt;Ava &amp; Co&lt;/b&gt; {{unknown}}");
  });
});
